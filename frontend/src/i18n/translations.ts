export type Language = "en" | "es";

export interface Translations {
  navContainers: string;
  navStacks: string;
  navImages: string;
  navVolumes: string;
  navNetworks: string;
  navRegistry: string;
  navSettings: string;
  searchPlaceholder: string;
  running: string;
  total: string;
  all: string;
  stopped: string;
  refresh: string;
  prune: string;
  console: string;
  registerStack: string;
  groupLogs: string;
  startAll: string;
  stopAll: string;
  restartGroup: string;
  linkFolder: string;
  autoDetected: string;
  standaloneContainers: string;
  composeGroup: string;
  palettePlaceholder: string;
  paletteNoResults: string;
  paletteComposeStacks: string;
  paletteContainers: string;
  paletteNavigation: string;
  paletteQuickActions: string;
  paletteSettingsLang: string;
  settingsTitle: string;
  settingsSubtitle: string;
  settingsGeneral: string;
  settingsLanguage: string;
  settingsRefreshInterval: string;
  settingsConsole: string;
  settingsDefaultShell: string;
  settingsConsoleFontSize: string;
  settingsSystem: string;
  settingsCloseToTray: string;
  settingsCloseToTrayDesc: string;
  settingsStartOnLogin: string;
  settingsStartOnLoginDesc: string;
  settingsPaths: string;
  settingsWslcPath: string;
  settingsComposePath: string;
  settingsPathPlaceholder: string;
  settingsSave: string;
  settingsSaved: string;
  switchLanguage: string;
  openShell: string;
  toggleConsole: string;
  startAllContainers: string;
  stopAllContainers: string;
  pruneUnused: string;
  noContainers: string;
  noStacks: string;
}

const en: Translations = {
  navContainers: "Containers",
  navStacks: "Stacks",
  navImages: "Images",
  navVolumes: "Volumes",
  navNetworks: "Networks",
  navRegistry: "Registry",
  navSettings: "Settings",
  searchPlaceholder: "Search...",
  running: "running",
  total: "total",
  all: "All",
  stopped: "Stopped",
  refresh: "Refresh",
  prune: "Prune",
  console: "Console",
  registerStack: "Register Stack",
  groupLogs: "Group Logs",
  startAll: "Start All",
  stopAll: "Stop All",
  restartGroup: "Restart Group",
  linkFolder: "Link Folder",
  autoDetected: "Auto-detected",
  standaloneContainers: "Standalone Containers",
  composeGroup: "Compose Group",
  palettePlaceholder: "Search stacks, containers, views, or run a command...",
  paletteNoResults: "No matching commands",
  paletteComposeStacks: "Compose Stacks",
  paletteContainers: "Containers",
  paletteNavigation: "Navigation",
  paletteQuickActions: "Quick Actions",
  paletteSettingsLang: "Settings & Language",
  settingsTitle: "Settings",
  settingsSubtitle: "Configure language, polling, console behavior, and Windows integration",
  settingsGeneral: "General",
  settingsLanguage: "Interface & Tray Language",
  settingsRefreshInterval: "Refresh Interval",
  settingsConsole: "Integrated Console",
  settingsDefaultShell: "Default Container Shell",
  settingsConsoleFontSize: "Console Font Size",
  settingsSystem: "Windows Behavior",
  settingsCloseToTray: "Close to System Tray",
  settingsCloseToTrayDesc: "Hide window to tray instead of quitting when clicking close",
  settingsStartOnLogin: "Start on Windows Login",
  settingsStartOnLoginDesc: "Register wslc-hub in Windows startup (HKCU Run)",
  settingsPaths: "Binary Overrides (Optional)",
  settingsWslcPath: "Custom wslc.exe Path",
  settingsComposePath: "Custom wslc-compose.exe Path",
  settingsPathPlaceholder: "Auto-detect from system PATH",
  settingsSave: "Save Settings",
  settingsSaved: "Settings saved",
  switchLanguage: "Switch Language to Español",
  openShell: "Open WSLC Shell",
  toggleConsole: "Toggle Integrated Console",
  startAllContainers: "Start All Stopped Containers",
  stopAllContainers: "Stop All Running Containers",
  pruneUnused: "Prune Unused Resources",
  noContainers: "No containers found",
  noStacks: "No stacks detected yet",
};

const es: Translations = {
  navContainers: "Contenedores",
  navStacks: "Stacks",
  navImages: "Imágenes",
  navVolumes: "Volúmenes",
  navNetworks: "Redes",
  navRegistry: "Registry",
  navSettings: "Ajustes",
  searchPlaceholder: "Buscar...",
  running: "activos",
  total: "total",
  all: "Todos",
  stopped: "Detenidos",
  refresh: "Actualizar",
  prune: "Limpiar",
  console: "Consola",
  registerStack: "Registrar Stack",
  groupLogs: "Logs de Grupo",
  startAll: "Iniciar Todos",
  stopAll: "Detener Todos",
  restartGroup: "Reiniciar Grupo",
  linkFolder: "Vincular Carpeta",
  autoDetected: "Auto-detectado",
  standaloneContainers: "Contenedores Independientes",
  composeGroup: "Grupo Compose",
  palettePlaceholder: "Buscar stacks, contenedores, vistas o ejecutar una acción...",
  paletteNoResults: "Sin comandos coincidentes",
  paletteComposeStacks: "Stacks Compose",
  paletteContainers: "Contenedores",
  paletteNavigation: "Navegación",
  paletteQuickActions: "Acciones Rápidas",
  paletteSettingsLang: "Ajustes e Idioma",
  settingsTitle: "Ajustes",
  settingsSubtitle: "Configura idioma, refresco, consola integrada e integración con Windows",
  settingsGeneral: "General",
  settingsLanguage: "Idioma de Interfaz y Bandeja",
  settingsRefreshInterval: "Intervalo de Refresco",
  settingsConsole: "Consola Integrada",
  settingsDefaultShell: "Shell por Defecto en Contenedores",
  settingsConsoleFontSize: "Tamaño de Fuente en Consola",
  settingsSystem: "Comportamiento en Windows",
  settingsCloseToTray: "Cerrar a la Bandeja del Sistema",
  settingsCloseToTrayDesc: "Ocultar la ventana en el tray al cerrar en lugar de salir",
  settingsStartOnLogin: "Iniciar con Windows",
  settingsStartOnLoginDesc: "Registrar wslc-hub en el inicio automático de Windows (HKCU Run)",
  settingsPaths: "Rutas de Binarios (Opcional)",
  settingsWslcPath: "Ruta personalizada de wslc.exe",
  settingsComposePath: "Ruta personalizada de wslc-compose.exe",
  settingsPathPlaceholder: "Detectar automáticamente desde PATH",
  settingsSave: "Guardar Ajustes",
  settingsSaved: "Ajustes guardados",
  switchLanguage: "Cambiar Idioma a English",
  openShell: "Abrir Consola WSLC",
  toggleConsole: "Mostrar / Ocultar Consola",
  startAllContainers: "Iniciar Contenedores Detenidos",
  stopAllContainers: "Detener Contenedores Activos",
  pruneUnused: "Limpiar Recursos sin Uso",
  noContainers: "No se encontraron contenedores",
  noStacks: "No hay stacks detectados",
};

export function getTranslations(lang: string): Translations {
  return lang === "es" ? es : en;
}
