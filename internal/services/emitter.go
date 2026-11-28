package services

type EventEmitter interface {
	Emit(name string, data any)
}

type DesktopHost interface {
	EventEmitter
	PickDirectory(title string) (string, error)
	PickFile(title string, filterName string, pattern string) (string, error)
	SaveFile(title string, defaultFilename string, filterName string, pattern string) (string, error)
	OpenURL(url string) error
	CopyText(text string) bool
	UpdateTrayRunningCount(running int)
}
