# WSLC Desktop

Native Windows desktop control center for **WSL Containers (`wslc`)**, **Compose stacks (`wslc-compose`)**, and **OCI registries**. Built with Go, Wails v3, React, TypeScript, and `xterm.js`.

## Features

- **Containers**: Start, stop, restart, run new containers (`wslc run`), inspect, and remove containers with live CPU/RAM metrics, clickable port links, Compose project grouping, and clear error handling for stale WSL bind mounts.
- **Compose Stacks**: Auto-detect running Compose projects or register local `compose.yaml` directories. Run `Up`, `Down`, `Restart`, `Rebuild`, group start/stop/restart, individual service start/stop/restart, edit `.env` files, open in VS Code, and stream merged group logs with per-service filtering.
- **Networks**: List, inspect (IPAM subnet/gateway, labels, attached containers), create custom networks (driver, CIDR subnet, gateway, internal, IPv6), connect/disconnect containers, and prune unused networks.
- **Images & Volumes**: Pull, push, tag, inspect layers/env/metadata, launch containers directly from images, manage volumes, and prune unused resources.
- **Docker Hub & OCI Registry**: Search Docker Hub, inspect repository READMEs and paginated tags with architecture badges and digests, pull specific tags, and manage multiple OCI registry profiles (`login` / `logout`).
- **Integrated Console Dock**: Resizable bottom dock with multi-tab native Windows ConPTY shells (`PowerShell`), container `exec` terminals, and live log streams.
- **WSL Engine Shutdown & Sleep Mode**: Shut down WSL2 (`wsl --shutdown`) from the sidebar, Command Palette, or System Tray to free `VmmemWSL` RAM. Polling pauses automatically while sleeping and wakes on demand or on any container/stack action.
- **Dynamic System Tray**: Single-instance desktop app with live container/stack submenus, active indicator badge, RAM summary, quick actions, and close-to-tray support.
- **Command Palette (`Ctrl + K`)**: Fast keyboard navigation and actions across stacks, containers, views, engine power, and language.
- **Settings**: Bilingual interface (`English` / `Español`), system-first theme with Light / Dark switch (pure black `#000000` dark mode), configurable refresh interval, default container shell, console font size, Windows startup toggle, and optional binary path overrides.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open Command Palette |
| `` Ctrl + ` `` | Toggle Integrated Console Dock |
| `Esc` | Close active modal or inspector drawer |

## Requirements

### Runtime
- Windows 10/11 (64-bit) with WSL2 enabled
- `wslc` installed and available in `PATH` (or configured in Settings)
- `wslc-compose` for Compose stack lifecycle actions (optional)
- Microsoft Edge WebView2 Runtime (bundled via bootstrapper in the NSIS installer)

### Development & Packaging
- Go 1.26+
- [Wails v3 CLI](https://v3.wails.io/) (`wails3`)
- [Bun](https://bun.sh/)
- [NSIS](https://nsis.sourceforge.io/) (`makensis`) for building the Windows installer

## Development

Run in development mode with hot reload:

```powershell
wails3 dev
```

Run static checks and tests:

```powershell
go vet ./...
go test -v ./...
```

## Build & Package

Build the standalone production executable (`bin/wslc-desktop.exe`):

```powershell
wails3 build
```

Build the Windows NSIS installer (`bin/wslc-desktop-amd64-installer.exe`):

```powershell
wails3 task package
```

For a per-user installer (`$LOCALAPPDATA\Programs\WSLC Desktop`) without admin UAC prompt:

```powershell
wails3 task package INSTALL_SCOPE=user
```

## Project Structure

```text
wslc-desktop/
├── main.go                     # Wails v3 app bootstrap, single instance, event wiring
├── tray_manager.go             # Dynamic Windows system tray menu and icon badge
├── internal/
│   ├── config/                 # Persistent settings and data directory paths
│   ├── domain/                 # Shared models and typed errors
│   ├── platform/               # wslc, wslc-compose, Docker Hub, ConPTY, hidden Windows subprocesses
│   └── services/               # HubService, Containers, Stacks, Images, Volumes, Networks, Logs, Terminal, Stats
├── frontend/
│   └── src/
│       ├── api/                # Wails v3 service bindings wrapper
│       ├── components/         # Views, drawers, modals, ConsoleDock, Sidebar
│       ├── hooks/              # Central hub state and event subscriptions
│       ├── i18n/               # English and Spanish translations
│       └── styles/             # Theme variables (pure black dark & light)
└── build/
    ├── config.yml              # Wails v3 project metadata
    └── windows/                # Icon, version info.json, manifest, NSIS installer scripts
```

## License

Copyright (c) 2026 FR.
