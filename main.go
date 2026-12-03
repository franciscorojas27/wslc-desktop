package main

import (
	"embed"
	"fmt"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
	"github.com/wailsapp/wails/v3/pkg/updater"
	ghprovider "github.com/wailsapp/wails/v3/pkg/updater/providers/github"

	"wslc-desktop/internal/config"
	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/platform"
	"wslc-desktop/internal/services"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/appicon.png
var trayBasePNG []byte

var appVersion = "1.3.1"

func init() {
	application.RegisterEvent[domain.LogLine]("hub:logs:line")
	application.RegisterEvent[domain.LogClosedEvent]("hub:logs:closed")
	application.RegisterEvent[domain.TerminalOutputEvent]("hub:terminal:data")
	application.RegisterEvent[domain.TerminalClosedEvent]("hub:terminal:closed")
	application.RegisterEvent[domain.StatsSnapshotEvent]("hub:stats")
	application.RegisterEvent[domain.OperationEvent]("hub:operation")
	application.RegisterEvent[domain.PullProgressEvent]("hub:pull")
	application.RegisterEvent[domain.SystemSummary]("hub:summary")
	application.RegisterEvent[config.AppSettings]("hub:settings")
	application.RegisterEvent[domain.TrayCommandEvent]("hub:tray:command")
	application.RegisterEvent[domain.EngineStateEvent]("hub:engine:sleeping")
	application.RegisterEvent[domain.UpdateStatus]("hub:update")
	application.RegisterEvent[string]("hub:refresh")
}

type wailsBridge struct {
	mu     sync.RWMutex
	app    *application.App
	window *application.WebviewWindow
}

func (b *wailsBridge) Emit(name string, data any) {
	b.mu.RLock()
	app := b.app
	b.mu.RUnlock()
	if app != nil {
		app.Event.Emit(name, data)
	}
}

func (b *wailsBridge) PickDirectory(title string) (string, error) {
	b.mu.RLock()
	app := b.app
	win := b.window
	b.mu.RUnlock()
	if app == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	dlg := app.Dialog.OpenFile().
		SetTitle(title).
		CanChooseDirectories(true).
		CanChooseFiles(false)
	if win != nil {
		dlg.AttachToWindow(win)
	}
	return dlg.PromptForSingleSelection()
}

func (b *wailsBridge) PickFile(title string, filterName string, pattern string) (string, error) {
	b.mu.RLock()
	app := b.app
	win := b.window
	b.mu.RUnlock()
	if app == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	dlg := app.Dialog.OpenFile().
		SetTitle(title).
		CanChooseDirectories(false).
		CanChooseFiles(true)
	if filterName != "" && pattern != "" {
		dlg.AddFilter(filterName, pattern)
	}
	if win != nil {
		dlg.AttachToWindow(win)
	}
	return dlg.PromptForSingleSelection()
}

func (b *wailsBridge) SaveFile(title string, defaultFilename string, filterName string, pattern string) (string, error) {
	b.mu.RLock()
	app := b.app
	win := b.window
	b.mu.RUnlock()
	if app == nil {
		return "", domain.ErrRuntimeUnavailable
	}
	dlg := app.Dialog.SaveFile().
		SetMessage(title).
		SetFilename(defaultFilename)
	if filterName != "" && pattern != "" {
		dlg.AddFilter(filterName, pattern)
	}
	if win != nil {
		dlg.AttachToWindow(win)
	}
	return dlg.PromptForSingleSelection()
}

func (b *wailsBridge) OpenURL(target string) error {
	b.mu.RLock()
	app := b.app
	b.mu.RUnlock()
	if app == nil {
		return nil
	}
	return app.Browser.OpenURL(target)
}

func (b *wailsBridge) CopyText(text string) bool {
	b.mu.RLock()
	app := b.app
	b.mu.RUnlock()
	if app == nil {
		return false
	}
	return app.Clipboard.SetText(text)
}

func (b *wailsBridge) UpdateTrayRunningCount(_ int) {}

func main() {
	sweepUpdateLeftovers()

	paths, err := config.ResolvePaths()
	if err != nil {
		log.Fatal(err)
	}

	bridge := &wailsBridge{}
	runner := platform.NewCommandRunner()
	wslcClient := platform.NewWSLCClient(runner)
	composeClient := platform.NewComposeClient(runner)
	registryClient := platform.NewRegistryClient()
	registryStore := platform.NewRegistryStore(paths.RegistriesFile)
	stackStore := platform.NewStackStore(paths.StacksFile)

	var triggerTraySync func()

	settingsSvc := services.NewSettingsService(paths.SettingsFile, runner, bridge, func(_ config.AppSettings) {
		if triggerTraySync != nil {
			go triggerTraySync()
		}
	})

	containerSvc := services.NewContainerService(wslcClient)
	stackSvc := services.NewStackService(stackStore, wslcClient, composeClient, runner, bridge)
	imageSvc := services.NewImageService(wslcClient, registryClient, registryStore, bridge)
	volumeSvc := services.NewVolumeService(wslcClient)
	networkSvc := services.NewNetworkService(wslcClient)
	logSvc := services.NewLogService(wslcClient, bridge)
	terminalSvc := services.NewTerminalService(runner, bridge)
	statsSvc := services.NewStatsService(wslcClient, bridge)
	pruneSvc := services.NewPruneService(wslcClient)
	hubSvc := services.NewHubService(
		containerSvc,
		stackSvc,
		imageSvc,
		volumeSvc,
		networkSvc,
		logSvc,
		terminalSvc,
		statsSvc,
		pruneSvc,
		settingsSvc,
		wslcClient,
		composeClient,
		bridge,
	)
	updaterSvc := services.NewUpdaterService(appVersion, bridge)
	hubSvc.SetUpdaterService(updaterSvc)

	notifSvc := notifications.New()
	sendNotif := func(title, body string) {
		if err := notifSvc.SendNotification(notifications.NotificationOptions{
			ID:    fmt.Sprintf("alert-%d", time.Now().UnixNano()),
			Title: title,
			Body:  body,
		}); err != nil {
			log.Printf("alert notification error: %v", err)
		}
	}
	statsSvc.SetAlertHooks(settingsSvc.Get, sendNotif)
	autoRestartSvc := services.NewAutoRestartService(settingsSvc.Get, sendNotif)

	var quitting atomic.Bool
	stopMonitor := make(chan struct{})
	var showWindow func()

	app := application.New(application.Options{
		Name:        "wslc-desktop",
		Description: "Native Windows desktop control center for wslc and wslc-compose",
		Services: []application.Service{
			application.NewService(hubSvc),
			application.NewService(notifSvc),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.fr.wslc-desktop",
			OnSecondInstanceLaunch: func(_ application.SecondInstanceData) {
				if showWindow != nil {
					showWindow()
				}
			},
		},
		OnShutdown: func() {
			close(stopMonitor)
			hubSvc.Shutdown()
		},
		Windows: application.WindowsOptions{
			DisableQuitOnLastWindowClosed: true,
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	mainWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "WSLC Desktop",
		Width:            1280,
		Height:           800,
		MinWidth:         980,
		MinHeight:        640,
		BackgroundColour: application.NewRGB(17, 19, 24),
		URL:              "/",
		Windows: application.WindowsWindow{
			Theme: application.Dark,
		},
	})

	showWindow = func() {
		if mainWindow.IsMinimised() {
			mainWindow.UnMinimise()
		}
		mainWindow.Show()
		mainWindow.Focus()
		statsSvc.SetVisible(true)
	}

	quitApp := func() {
		quitting.Store(true)
		hubSvc.Shutdown()
		app.Quit()
	}

	mainWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if quitting.Load() || !settingsSvc.Get().CloseToTray {
			quitting.Store(true)
			hubSvc.Shutdown()
			return
		}
		statsSvc.SetVisible(false)
		mainWindow.Hide()
		e.Cancel()
	})

	tray := app.SystemTray.New()
	tray.OnClick(func() {
		if mainWindow.IsVisible() {
			mainWindow.Focus()
		} else {
			showWindow()
		}
	})
	tray.OnDoubleClick(func() {
		showWindow()
	})

	dynTray := newDynamicTray(app, tray, hubSvc, trayBasePNG, showWindow, quitApp)

	bridge.mu.Lock()
	bridge.app = app
	bridge.window = mainWindow
	bridge.mu.Unlock()

	stableGH, errStable := ghprovider.New(ghprovider.Config{
		Repository:    "franciscorojas27/wslc-desktop",
		ChecksumAsset: "checksums.txt",
	})
	betaGH, errBeta := ghprovider.New(ghprovider.Config{
		Repository:    "franciscorojas27/wslc-desktop",
		ChecksumAsset: "checksums.txt",
		Prerelease:    true,
	})
	channel := services.NewChannelProvider(stableGH, betaGH, func() bool { return settingsSvc.Get().BetaChannel })
	channel.SetProgressHandler(updaterSvc.ReportProgress)
	if errStable != nil || errBeta != nil {
		log.Printf("updater github provider error: %v %v", errStable, errBeta)
	} else if err := app.Updater.Init(updater.Config{
		CurrentVersion: appVersion,
		Providers:      []updater.Provider{channel},
	}); err != nil {
		log.Printf("updater init error: %v", err)
	} else {
		updaterSvc.SetUpdater(app.Updater)
		go func() {
			timer := time.NewTimer(3 * time.Second)
			defer timer.Stop()
			select {
			case <-stopMonitor:
				return
			case <-timer.C:
				_, _ = updaterSvc.Check(settingsSvc.Get().AutoUpdate)
			}

			ticker := time.NewTicker(4 * time.Hour)
			defer ticker.Stop()
			for {
				select {
				case <-stopMonitor:
					return
				case <-ticker.C:
					_, _ = updaterSvc.Check(settingsSvc.Get().AutoUpdate)
				}
			}
		}()
	}

	triggerTraySync = func() {
		sleeping := hubSvc.IsEngineSleeping()
		if sleeping {
			dynTray.Refresh(settingsSvc.Get().Language, true, nil, nil, nil)
			return
		}
		containers, _ := hubSvc.ListContainers()
		autoRestartSvc.Evaluate(containers, hubSvc.StartContainer)
		stacks, _ := hubSvc.ListStacks()
		stats, _ := hubSvc.GetStats()
		dynTray.Refresh(settingsSvc.Get().Language, false, stacks, containers, stats)
	}

	hubSvc.SetEngineStateCallback(func(_ bool) {
		if triggerTraySync != nil {
			go triggerTraySync()
		}
	})

	statsSvc.Start()

	go func() {
		syncAll := func() {
			if hubSvc.IsEngineSleeping() {
				triggerTraySync()
				return
			}
			summary := hubSvc.GetSummary()
			app.Event.Emit("hub:summary", summary)
			triggerTraySync()
		}

		syncAll()
		for {
			interval := time.Duration(settingsSvc.Get().RefreshIntervalMs) * time.Millisecond
			if interval < 2*time.Second {
				interval = 5 * time.Second
			}
			timer := time.NewTimer(interval)
			select {
			case <-stopMonitor:
				timer.Stop()
				return
			case <-timer.C:
				syncAll()
			}
		}
	}()

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
