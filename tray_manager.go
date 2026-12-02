package main

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"math"
	"strconv"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"

	"wslc-desktop/internal/domain"
	"wslc-desktop/internal/services"
)

type trayStrings struct {
	runningStatus       string
	engineStoppedStatus string
	stacks              string
	containers          string
	noStacks            string
	noContainers        string
	startUp             string
	stopDown            string
	restartGroup        string
	groupLogs           string
	start               string
	stop                string
	restart             string
	openTerminal        string
	openLogs            string
	copyPort            string
	openApp             string
	openShell           string
	stopAll             string
	stopAllTitle        string
	stopAllMsg          string
	pruneUnused         string
	pruneTitle          string
	pruneMsg            string
	shutdownEngine      string
	shutdownEngineTitle string
	shutdownEngineMsg   string
	wakeEngine          string
	confirm             string
	cancel              string
	quit                string
	tooltipFmt          string
	tooltipFailedFmt    string
	tooltipStopped      string
}

func getTrayStrings(lang string) trayStrings {
	if lang == "es" {
		return trayStrings{
			runningStatus:       "Activos: %d · %s RAM",
			engineStoppedStatus: "Motor apagado (modo reposo)",
			stacks:              "Stacks",
			containers:          "Contenedores",
			noStacks:            "Sin stacks",
			noContainers:        "Sin contenedores",
			startUp:             "Iniciar / Up",
			stopDown:            "Detener / Down",
			restartGroup:        "Reiniciar grupo",
			groupLogs:           "Abrir logs del grupo",
			start:               "Iniciar",
			stop:                "Detener",
			restart:             "Reiniciar",
			openTerminal:        "Abrir terminal",
			openLogs:            "Abrir logs",
			copyPort:            "Copiar puerto (%s)",
			openApp:             "Abrir WSLC Desktop",
			openShell:           "Abrir consola",
			stopAll:             "Detener todos los activos",
			stopAllTitle:        "Detener contenedores",
			stopAllMsg:          "¿Detener todos los contenedores WSL activos?",
			pruneUnused:         "Limpiar recursos sin uso",
			pruneTitle:          "Limpiar recursos",
			pruneMsg:            "¿Eliminar contenedores detenidos, imágenes sin uso y volúmenes huérfanos?",
			shutdownEngine:      "Apagar motor WSL",
			shutdownEngineTitle: "Apagar motor WSL",
			shutdownEngineMsg:   "¿Apagar WSL2 (wsl --shutdown) para liberar RAM? Se detendrán todos los contenedores y terminales.",
			wakeEngine:          "Encender motor WSL",
			confirm:             "Confirmar",
			cancel:              "Cancelar",
			quit:                "Salir",
			tooltipFmt:          "WSLC Desktop · %d activos · %.1f%% CPU · %s RAM",
			tooltipFailedFmt:    "WSLC Desktop · %d fallidos · %d activos · %.1f%% CPU · %s RAM",
			tooltipStopped:      "WSLC Desktop · Motor apagado",
		}
	}
	return trayStrings{
		runningStatus:       "Running: %d · %s RAM",
		engineStoppedStatus: "Engine stopped (sleep mode)",
		stacks:              "Stacks",
		containers:          "Containers",
		noStacks:            "No stacks",
		noContainers:        "No containers",
		startUp:             "Start / Up",
		stopDown:            "Stop / Down",
		restartGroup:        "Restart Group",
		groupLogs:           "Open Group Logs",
		start:               "Start",
		stop:                "Stop",
		restart:             "Restart",
		openTerminal:        "Open Terminal",
		openLogs:            "Open Logs",
		copyPort:            "Copy Port (%s)",
		openApp:             "Open WSLC Desktop",
		openShell:           "Open Shell",
		stopAll:             "Stop All Running",
		stopAllTitle:        "Stop all containers",
		stopAllMsg:          "Stop all currently running WSL containers?",
		pruneUnused:         "Prune Unused",
		pruneTitle:          "Prune unused resources",
		pruneMsg:            "Remove all stopped containers, unused images, and orphan volumes?",
		shutdownEngine:      "Shutdown WSL Engine",
		shutdownEngineTitle: "Shutdown WSL Engine",
		shutdownEngineMsg:   "Shut down WSL2 (wsl --shutdown) to free RAM? All running containers and terminal sessions will stop.",
		wakeEngine:          "Wake WSL Engine",
		confirm:             "Confirm",
		cancel:              "Cancel",
		quit:                "Quit",
			tooltipFmt:          "WSLC Desktop · %d running · %.1f%% CPU · %s RAM",
			tooltipFailedFmt:    "WSLC Desktop · %d failed · %d running · %.1f%% CPU · %s RAM",
			tooltipStopped:      "WSLC Desktop · Engine stopped",
	}
}

type dynamicTray struct {
	mu          sync.Mutex
	app         *application.App
	tray        *application.SystemTray
	hubSvc      *services.HubService
	showWindow  func()
	quitApp     func()
	idleIcon      []byte
	activeIcon    []byte
	errorIcon     []byte
	lastSig       string
	lastIconState string
	hasIconSet    bool
	lastTooltip   string
}

func newDynamicTray(
	app *application.App,
	tray *application.SystemTray,
	hubSvc *services.HubService,
	basePNG []byte,
	showWindow func(),
	quitApp func(),
) *dynamicTray {
	idle, active, errIcon := buildTrayIconVariants(basePNG)
	return &dynamicTray{
		app:        app,
		tray:       tray,
		hubSvc:     hubSvc,
		showWindow: showWindow,
		quitApp:    quitApp,
		idleIcon:   idle,
		activeIcon: active,
		errorIcon:  errIcon,
	}
}

func (d *dynamicTray) Refresh(lang string, sleeping bool, stacks []domain.Stack, containers []domain.Container, stats []domain.ContainerStats) {
	running := 0
	failed := 0
	if !sleeping {
		for _, c := range containers {
			st := strings.ToLower(c.State)
			if st == "running" {
				running++
			}
			if st == "dead" || st == "restarting" || strings.Contains(strings.ToLower(c.Status), "unhealthy") ||
				(st == "exited" && isNonZeroExitStatus(c.Status)) {
				failed++
			}
		}
	}
	totalMemLabel := formatTotalMemoryMB(stats)
	totalCPU := sumTotalCPUPerc(stats)
	tr := getTrayStrings(lang)

	tooltip := fmt.Sprintf(tr.tooltipFmt, running, totalCPU, totalMemLabel)
	iconState := "idle"
	if sleeping {
		tooltip = tr.tooltipStopped
	} else if failed > 0 {
		iconState = "error"
		tooltip = fmt.Sprintf(tr.tooltipFailedFmt, failed, running, totalCPU, totalMemLabel)
	} else if running > 0 {
		iconState = "active"
	}

	var sig strings.Builder
	sig.WriteString(lang)
	sig.WriteString("|sleep:")
	sig.WriteString(strconv.FormatBool(sleeping))
	sig.WriteString("|")
	sig.WriteString(totalMemLabel)
	if !sleeping {
		for _, s := range stacks {
			sig.WriteString("|s:")
			sig.WriteString(s.ID)
			sig.WriteString(":")
			sig.WriteString(strconv.Itoa(s.RunningCount))
			sig.WriteString("/")
			sig.WriteString(strconv.Itoa(s.TotalCount))
		}
		for _, c := range containers {
			sig.WriteString("|c:")
			sig.WriteString(c.ID)
			sig.WriteString(":")
			sig.WriteString(c.State)
			for _, p := range c.Ports {
				sig.WriteString(":")
				sig.WriteString(p.Address)
			}
		}
	}
	signature := sig.String()

	d.mu.Lock()
	defer d.mu.Unlock()

	if !d.hasIconSet || d.lastIconState != iconState {
		switch iconState {
		case "error":
			if len(d.errorIcon) > 0 {
				d.tray.SetIcon(d.errorIcon)
			}
		case "active":
			if len(d.activeIcon) > 0 {
				d.tray.SetIcon(d.activeIcon)
			}
		default:
			if len(d.idleIcon) > 0 {
				d.tray.SetIcon(d.idleIcon)
			}
		}
		d.lastIconState = iconState
		d.hasIconSet = true
	}

	if d.lastTooltip != tooltip {
		d.tray.SetTooltip(tooltip)
		d.lastTooltip = tooltip
	}

	if d.lastSig == signature {
		return
	}
	d.lastSig = signature

	menu := d.app.NewMenu()
	if sleeping {
		statusItem := menu.Add(tr.engineStoppedStatus)
		statusItem.SetEnabled(false)
		menu.AddSeparator()
		menu.Add(tr.wakeEngine).OnClick(func(_ *application.Context) {
			go func() {
				_ = d.hubSvc.WakeWSLEngine()
			}()
		})
		menu.Add(tr.openApp).OnClick(func(_ *application.Context) {
			d.showWindow()
		})
		menu.AddSeparator()
		menu.Add(tr.quit).OnClick(func(_ *application.Context) {
			d.quitApp()
		})
		d.tray.SetMenu(menu)
		return
	}

	statusItem := menu.Add(fmt.Sprintf(tr.runningStatus, running, totalMemLabel))
	statusItem.SetEnabled(false)
	menu.AddSeparator()

	stacksMenu := menu.AddSubmenu(tr.stacks)
	if len(stacks) == 0 {
		empty := stacksMenu.Add(tr.noStacks)
		empty.SetEnabled(false)
	} else {
		for _, item := range stacks {
			st := item
			dot := "○"
			if st.RunningCount > 0 {
				dot = "●"
			}
			sub := stacksMenu.AddSubmenu(fmt.Sprintf("%s %s (%d/%d)", dot, st.Name, st.RunningCount, st.TotalCount))
			sub.Add(tr.startUp).OnClick(func(_ *application.Context) {
				go func() {
					if st.Discovered {
						_ = d.hubSvc.StartStackByProject(st.ProjectName)
					} else {
						_ = d.hubSvc.StackUp(st.ID, false)
					}
					d.app.Event.Emit("hub:refresh", "tray")
				}()
			})
			sub.Add(tr.stopDown).OnClick(func(_ *application.Context) {
				go func() {
					if st.Discovered {
						_ = d.hubSvc.StopStackByProject(st.ProjectName)
					} else {
						_ = d.hubSvc.StackDown(st.ID)
					}
					d.app.Event.Emit("hub:refresh", "tray")
				}()
			})
			sub.Add(tr.restartGroup).OnClick(func(_ *application.Context) {
				go func() {
					if st.Discovered {
						_ = d.hubSvc.RestartStackByProject(st.ProjectName)
					} else {
						_ = d.hubSvc.StackRestart(st.ID)
					}
					d.app.Event.Emit("hub:refresh", "tray")
				}()
			})
			sub.AddSeparator()
			sub.Add(tr.groupLogs).OnClick(func(_ *application.Context) {
				d.showWindow()
				d.app.Event.Emit("hub:tray:command", domain.TrayCommandEvent{
					Action:      "group-logs",
					ProjectName: st.ProjectName,
					TargetName:  st.Name,
				})
			})
		}
	}

	containersMenu := menu.AddSubmenu(tr.containers)
	if len(containers) == 0 {
		empty := containersMenu.Add(tr.noContainers)
		empty.SetEnabled(false)
	} else {
		for _, item := range containers {
			c := item
			isRunning := c.State == "running"
			dot := "○"
			if isRunning {
				dot = "●"
			}
			displayName := c.Name
			if displayName == "" {
				displayName = c.ShortID
			}
			sub := containersMenu.AddSubmenu(fmt.Sprintf("%s %s", dot, displayName))
			if isRunning {
				sub.Add(tr.stop).OnClick(func(_ *application.Context) {
					go func() {
						_ = d.hubSvc.StopContainer(c.ID)
						d.app.Event.Emit("hub:refresh", "tray")
					}()
				})
			} else {
				sub.Add(tr.start).OnClick(func(_ *application.Context) {
					go func() {
						_ = d.hubSvc.StartContainer(c.ID)
						d.app.Event.Emit("hub:refresh", "tray")
					}()
				})
			}
			sub.Add(tr.restart).OnClick(func(_ *application.Context) {
				go func() {
					_ = d.hubSvc.RestartContainer(c.ID)
					d.app.Event.Emit("hub:refresh", "tray")
				}()
			})
			sub.AddSeparator()
			if isRunning {
				sub.Add(tr.openTerminal).OnClick(func(_ *application.Context) {
					d.showWindow()
					d.app.Event.Emit("hub:tray:command", domain.TrayCommandEvent{
						Action:     "terminal",
						TargetID:   c.ID,
						TargetName: displayName,
					})
				})
			}
			sub.Add(tr.openLogs).OnClick(func(_ *application.Context) {
				d.showWindow()
				d.app.Event.Emit("hub:tray:command", domain.TrayCommandEvent{
					Action:     "logs",
					TargetID:   c.ID,
					TargetName: displayName,
				})
			})
			if len(c.Ports) > 0 {
				sub.AddSeparator()
				for _, portItem := range c.Ports {
					addr := portItem.Address
					sub.Add(fmt.Sprintf(tr.copyPort, addr)).OnClick(func(_ *application.Context) {
						d.app.Clipboard.SetText(addr)
					})
				}
			}
		}
	}

	menu.AddSeparator()
	menu.Add(tr.openApp).OnClick(func(_ *application.Context) {
		d.showWindow()
	})
	menu.Add(tr.openShell).OnClick(func(_ *application.Context) {
		d.showWindow()
		d.app.Event.Emit("hub:tray:command", domain.TrayCommandEvent{
			Action: "shell",
		})
	})

	stopAllItem := menu.Add(tr.stopAll)
	stopAllItem.SetEnabled(running > 0)
	stopAllItem.OnClick(func(_ *application.Context) {
		dlg := d.app.Dialog.Question().
			SetTitle(tr.stopAllTitle).
			SetMessage(tr.stopAllMsg)
		confirmBtn := dlg.AddButton(tr.confirm)
		cancelBtn := dlg.AddButton(tr.cancel)
		dlg.SetDefaultButton(cancelBtn)
		dlg.SetCancelButton(cancelBtn)
		confirmBtn.OnClick(func() {
			go func() {
				_, _ = d.hubSvc.StopAllRunningContainers()
				d.app.Event.Emit("hub:refresh", "tray-stop-all")
			}()
		})
		dlg.Show()
	})

	menu.Add(tr.pruneUnused).OnClick(func(_ *application.Context) {
		dlg := d.app.Dialog.Question().
			SetTitle(tr.pruneTitle).
			SetMessage(tr.pruneMsg)
		confirmBtn := dlg.AddButton(tr.confirm)
		cancelBtn := dlg.AddButton(tr.cancel)
		dlg.SetDefaultButton(cancelBtn)
		dlg.SetCancelButton(cancelBtn)
		confirmBtn.OnClick(func() {
			go func() {
				_, _ = d.hubSvc.PruneAll()
				d.app.Event.Emit("hub:refresh", "tray-prune")
			}()
		})
		dlg.Show()
	})

	menu.Add(tr.shutdownEngine).OnClick(func(_ *application.Context) {
		dlg := d.app.Dialog.Question().
			SetTitle(tr.shutdownEngineTitle).
			SetMessage(tr.shutdownEngineMsg)
		confirmBtn := dlg.AddButton(tr.confirm)
		cancelBtn := dlg.AddButton(tr.cancel)
		dlg.SetDefaultButton(cancelBtn)
		dlg.SetCancelButton(cancelBtn)
		confirmBtn.OnClick(func() {
			go func() {
				_ = d.hubSvc.ShutdownWSLEngine()
			}()
		})
		dlg.Show()
	})

	menu.AddSeparator()
	menu.Add(tr.quit).OnClick(func(_ *application.Context) {
		d.quitApp()
	})

	d.tray.SetMenu(menu)
}

func buildTrayIconVariants(basePNG []byte) ([]byte, []byte, []byte) {
	decoded, err := png.Decode(bytes.NewReader(basePNG))
	if err != nil {
		return basePNG, basePNG, basePNG
	}

	makeDot := func(dot color.RGBA) []byte {
		bounds := decoded.Bounds()
		img := image.NewRGBA(image.Rect(0, 0, bounds.Dx(), bounds.Dy()))
		draw.Draw(img, img.Bounds(), decoded, bounds.Min, draw.Src)

		w := float64(bounds.Dx())
		h := float64(bounds.Dy())
		cx := w * 0.78
		cy := h * 0.78
		outerR := w * 0.20
		innerR := w * 0.14

		for y := 0; y < bounds.Dy(); y++ {
			for x := 0; x < bounds.Dx(); x++ {
				dist := math.Hypot(float64(x)+0.5-cx, float64(y)+0.5-cy)
				if dist <= innerR {
					img.SetRGBA(x, y, dot)
				} else if dist <= outerR {
					img.SetRGBA(x, y, color.RGBA{0, 0, 0, 255})
				}
			}
		}

		var out bytes.Buffer
		if encErr := png.Encode(&out, img); encErr != nil {
			return basePNG
		}
		return out.Bytes()
	}

	active := makeDot(color.RGBA{16, 185, 129, 255})
	errIcon := makeDot(color.RGBA{239, 68, 68, 255})
	return basePNG, active, errIcon
}

func sumTotalCPUPerc(stats []domain.ContainerStats) float64 {
	var sum float64
	for _, st := range stats {
		v, err := strconv.ParseFloat(strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(st.CPUPerc), "%")), 64)
		if err == nil && v > 0 {
			sum += v
		}
	}
	return sum
}

func isNonZeroExitStatus(status string) bool {
	lower := strings.ToLower(status)
	idx := strings.Index(lower, "exited (")
	if idx < 0 {
		return false
	}
	rest := lower[idx+len("exited ("):]
	end := strings.IndexByte(rest, ')')
	if end <= 0 {
		return false
	}
	code := strings.TrimSpace(rest[:end])
	return code != "" && code != "0"
}

func formatTotalMemoryMB(stats []domain.ContainerStats) string {
	var totalBytes float64
	for _, st := range stats {
		usedPart, _, _ := strings.Cut(st.MemUsage, "/")
		totalBytes += parseMemStringBytes(strings.TrimSpace(usedPart))
	}
	if totalBytes <= 0 {
		return "0 MB"
	}
	mb := totalBytes / (1024 * 1024)
	if mb >= 1024 {
		return fmt.Sprintf("%.1f GB", mb/1024)
	}
	return fmt.Sprintf("%.0f MB", mb)
}

func parseMemStringBytes(raw string) float64 {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return 0
	}
	i := 0
	for i < len(trimmed) && ((trimmed[i] >= '0' && trimmed[i] <= '9') || trimmed[i] == '.') {
		i++
	}
	if i == 0 {
		return 0
	}
	val, err := strconv.ParseFloat(trimmed[:i], 64)
	if err != nil {
		return 0
	}
	unit := strings.ToLower(strings.TrimSpace(trimmed[i:]))
	switch unit {
	case "kb", "kib":
		return val * 1024
	case "mb", "mib":
		return val * 1024 * 1024
	case "gb", "gib":
		return val * 1024 * 1024 * 1024
	case "tb", "tib":
		return val * 1024 * 1024 * 1024 * 1024
	default:
		return val
	}
}
