// Package paths возвращает стандартные каталоги приложения.
package paths

import (
	"os"
	"path/filepath"
)

const appName = "wvlgCast"

// DataDir — каталог настроек: %APPDATA%\wvlgCast
func DataDir() string {
	base, err := os.UserConfigDir()
	if err != nil || base == "" {
		base = os.TempDir()
	}
	return filepath.Join(base, appName)
}

// CacheDir — каталог для распакованных бинарников: %LOCALAPPDATA%\wvlgCast
func CacheDir() string {
	base, err := os.UserCacheDir()
	if err != nil || base == "" {
		base = os.TempDir()
	}
	return filepath.Join(base, appName)
}

// BinDir — каталог распакованных adb/scrcpy.
func BinDir() string { return filepath.Join(CacheDir(), "bin") }

// SettingsPath — файл настроек.
func SettingsPath() string { return filepath.Join(DataDir(), "settings.json") }

// LogPath — файл лога.
func LogPath() string { return filepath.Join(DataDir(), "wvlgcast.log") }
