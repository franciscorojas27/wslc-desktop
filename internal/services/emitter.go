package services

type EventEmitter interface {
	Emit(name string, data any)
}

type DesktopHost interface {
	EventEmitter
	PickDirectory(title string) (string, error)
	OpenURL(url string) error
	CopyText(text string) bool
	UpdateTrayRunningCount(running int)
}
