package main

import (
	"embed"

	"github.com/Fal00n/wvlgcast/internal/singleinstance"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed all:bin
var bins embed.FS

func main() {
	// Второй экземпляр не нужен: он мешает первому работать с adb и scrcpy.
	already, release, mErr := singleinstance.Acquire("wvlgCast-single-instance")
	if mErr == nil && already {
		singleinstance.Notice("wvlgCast", "Приложение уже запущено.\n\nВторое окно открыть нельзя.")
		return
	}
	if release != nil {
		defer release()
	}

	app := NewApp(bins)

	err := wails.Run(&options.App{
		Title:     "wvlgCast",
		Width:     1100,
		Height:    740,
		MinWidth:  900,
		MinHeight: 600,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 12, G: 12, B: 14, A: 1},
		Windows: &windows.Options{
			// Заголовок окна следует теме Windows — как и сам интерфейс.
			Theme: windows.SystemDefault,
		},
		OnStartup:  app.startup,
		OnShutdown: app.shutdown,
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
