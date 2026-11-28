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

	"wslc-hub/internal/config"
	"wslc-hub/internal/domain"
	"wslc-hub/internal/platform"
	"wslc-hub/internal/services"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/windows/icon.ico
var trayIcon []byte

func init() {
	application.RegisterEvent[domain.LogLine]("hub:logs:line")
	application.RegisterEvent[domain.LogClosedEvent]("hub:logs:closed")
	application.RegisterEvent[domain.TerminalOutputEvent]("hub:terminal:data")
	application.RegisterEvent[domain.TerminalClosedEvent]("hub:terminal:closed")
	application.RegisterEvent[domain.StatsSnapshotEvent]("hub:stats")
	application.RegisterEvent[domain.OperationEvent]("hub:operation")
	application.RegisterEvent[domain.PullProgressEvent]("hub:pull")
	application.RegisterEvent[domain.SystemSummary]("hub:summary")
	application.RegisterEvent[string]("hub:refresh")
}

type wailsBridge struct {
	mu         sync.RWMutex
	app        *application.App
	window     *application.WebviewWindow
	tray       *application.SystemTray
	trayMenu   *application.Menu
	statusItem *application.MenuItem
	stopAllBtn *application.MenuItem
	lastCount  int
	hasCount   bool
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

func (b *wailsBridge) UpdateTrayRunningCount(running int) {
	b.mu.Lock()
	if b.hasCount && b.lastCount == running {
		b.mu.Unlock()
		return
	}
	b.lastCount = running
	b.hasCount = true
	tray := b.tray
	statusItem := b.statusItem
	stopAllBtn := b.stopAllBtn
	trayMenu := b.trayMenu
	b.mu.Unlock()

	label := fmt.Sprintf("Running containers: %d", running)
	tooltip := fmt.Sprintf("wslc-hub — %d running", running)
	if tray != nil {
		tray.SetTooltip(tooltip)
	}
	if statusItem != nil {
		statusItem.SetLabel(label)
	}
	if stopAllBtn != nil {
		stopAllBtn.SetEnabled(running > 0)
	}
	if trayMenu != nil {
		trayMenu.Update()
	}
}

func main() {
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

	containerSvc := services.NewContainerService(wslcClient)
	stackSvc := services.NewStackService(stackStore, wslcClient, composeClient, runner, bridge)
	imageSvc := services.NewImageService(wslcClient, registryClient, registryStore, bridge)
	volumeSvc := services.NewVolumeService(wslcClient)
	logSvc := services.NewLogService(wslcClient, bridge)
	terminalSvc := services.NewTerminalService(runner, bridge)
	statsSvc := services.NewStatsService(wslcClient, bridge)
	pruneSvc := services.NewPruneService(wslcClient)
	hubSvc := services.NewHubService(
		containerSvc,
		stackSvc,
		imageSvc,
		volumeSvc,
		logSvc,
		terminalSvc,
		statsSvc,
		pruneSvc,
		wslcClient,
		composeClient,
		bridge,
	)

	var quitting atomic.Bool
	stopMonitor := make(chan struct{})
	var showWindow func()

	app := application.New(application.Options{
		Name:        "wslc-hub",
		Description: "Native desktop control center for wslc and wslc-compose",
		Services: []application.Service{
			application.NewService(hubSvc),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.wslc-hub.desktop",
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
		Title:            "wslc-hub",
		Width:            1280,
		Height:           800,
		MinWidth:         980,
		MinHeight:        640,
		BackgroundColour: application.NewRGB(0, 0, 0),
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

	mainWindow.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if quitting.Load() {
			return
		}
		statsSvc.SetVisible(false)
		mainWindow.Hide()
		e.Cancel()
	})

	tray := app.SystemTray.New()
	tray.SetIcon(trayIcon)
	tray.SetTooltip("wslc-hub")

	trayMenu := app.NewMenu()
	statusItem := trayMenu.Add("Running containers: 0")
	statusItem.SetEnabled(false)
	trayMenu.AddSeparator()
	trayMenu.Add("Open wslc-hub").OnClick(func(_ *application.Context) {
		showWindow()
	})
	trayMenu.Add("Refresh").OnClick(func(_ *application.Context) {
		app.Event.Emit("hub:refresh", "tray")
	})
	stopAllBtn := trayMenu.Add("Stop all running containers")
	stopAllBtn.SetEnabled(false)
	stopAllBtn.OnClick(func(_ *application.Context) {
		dlg := app.Dialog.Question().
			SetTitle("Stop all containers").
			SetMessage("Stop all currently running WSL containers?")
		confirmBtn := dlg.AddButton("Stop All")
		cancelBtn := dlg.AddButton("Cancel")
		dlg.SetDefaultButton(cancelBtn)
		dlg.SetCancelButton(cancelBtn)
		confirmBtn.OnClick(func() {
			go func() {
				_, _ = hubSvc.StopAllRunningContainers()
				app.Event.Emit("hub:refresh", "tray-stop-all")
			}()
		})
		dlg.Show()
	})
	trayMenu.AddSeparator()
	trayMenu.Add("Quit").OnClick(func(_ *application.Context) {
		quitting.Store(true)
		hubSvc.Shutdown()
		app.Quit()
	})

	tray.SetMenu(trayMenu)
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

	bridge.mu.Lock()
	bridge.app = app
	bridge.window = mainWindow
	bridge.tray = tray
	bridge.trayMenu = trayMenu
	bridge.statusItem = statusItem
	bridge.stopAllBtn = stopAllBtn
	bridge.mu.Unlock()

	statsSvc.Start()

	go func() {
		ticker := time.NewTicker(config.DefaultPollInterval)
		defer ticker.Stop()

		emitSummary := func() {
			summary := hubSvc.GetSummary()
			app.Event.Emit("hub:summary", summary)
		}

		emitSummary()
		for {
			select {
			case <-stopMonitor:
				return
			case <-ticker.C:
				emitSummary()
			}
		}
	}()

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
