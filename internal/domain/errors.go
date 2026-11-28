package domain

import "errors"

var (
	ErrNotFound           = errors.New("resource not found")
	ErrAlreadyExists      = errors.New("resource already exists")
	ErrInvalidStack       = errors.New("invalid compose stack")
	ErrInUse              = errors.New("resource is in use")
	ErrStaleBindMount     = errors.New("bind mount unavailable")
	ErrRuntimeUnavailable = errors.New("wslc runtime unavailable")
)
