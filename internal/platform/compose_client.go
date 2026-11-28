package platform

import (
	"context"
)

type ComposeClient struct {
	runner *CommandRunner
}

func NewComposeClient(runner *CommandRunner) *ComposeClient {
	return &ComposeClient{runner: runner}
}

func (c *ComposeClient) IsAvailable() bool {
	_, err := c.runner.ResolveCompose()
	return err == nil
}

func (c *ComposeClient) Up(ctx context.Context, dir string, composeFile string, rebuild bool, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveCompose()
	if err != nil {
		return err
	}
	args := []string{"-f", composeFile, "up", "-d"}
	if rebuild {
		args = append(args, "--build")
	}
	return c.runner.RunStream(ctx, bin, dir, onLine, args...)
}

func (c *ComposeClient) Down(ctx context.Context, dir string, composeFile string, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveCompose()
	if err != nil {
		return err
	}
	return c.runner.RunStream(ctx, bin, dir, onLine, "-f", composeFile, "down")
}

func (c *ComposeClient) Restart(ctx context.Context, dir string, composeFile string, onLine func(stream string, line string)) error {
	bin, err := c.runner.ResolveCompose()
	if err != nil {
		return err
	}
	return c.runner.RunStream(ctx, bin, dir, onLine, "-f", composeFile, "restart")
}
