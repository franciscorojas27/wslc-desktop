package services

import (
	"context"
	"io"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/updater"
)

// ChannelProvider routes update checks to the stable or beta (pre-release)
// GitHub provider depending on a live setting, and reports download progress.
// The Wails updater only allows Init once, so the channel switch lives here.
type ChannelProvider struct {
	stable updater.Provider
	beta   updater.Provider
	useBeta func() bool

	mu         sync.Mutex
	last       updater.Provider
	onProgress func(written, total int64)
}

func NewChannelProvider(stable, beta updater.Provider, useBeta func() bool) *ChannelProvider {
	return &ChannelProvider{stable: stable, beta: beta, useBeta: useBeta, last: stable}
}

func (p *ChannelProvider) SetProgressHandler(fn func(written, total int64)) {
	p.mu.Lock()
	p.onProgress = fn
	p.mu.Unlock()
}

func (p *ChannelProvider) Name() string { return p.stable.Name() }

func (p *ChannelProvider) Check(ctx context.Context, req updater.CheckRequest) (*updater.Release, error) {
	inner := p.stable
	if p.useBeta != nil && p.useBeta() && p.beta != nil {
		inner = p.beta
	}
	p.mu.Lock()
	p.last = inner
	p.mu.Unlock()
	return inner.Check(ctx, req)
}

func (p *ChannelProvider) Download(ctx context.Context, r *updater.Release, dst io.Writer, onProgress func(written, total int64)) error {
	p.mu.Lock()
	inner := p.last
	handler := p.onProgress
	p.mu.Unlock()
	return inner.Download(ctx, r, dst, func(written, total int64) {
		if handler != nil {
			handler(written, total)
		}
		if onProgress != nil {
			onProgress(written, total)
		}
	})
}
