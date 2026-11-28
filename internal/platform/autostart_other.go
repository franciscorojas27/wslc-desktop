//go:build !windows

package platform

func SetStartOnLogin(_ bool) error {
	return nil
}
