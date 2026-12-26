package main

import (
	"embed"
	"log"

	"entangled-client/vpncore"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	if err := vpncore.InitLogger(); err != nil {
		log.Fatal(err)
	}
	defer vpncore.CloseLogger()

	app := NewApp()
	cfg := app.LoadConfig()

	winTheme := windows.Dark
	bg := &options.RGBA{R: 5, G: 5, B: 5, A: 255}
	if cfg.Theme == "light" {
		winTheme = windows.Light
		bg = &options.RGBA{R: 245, G: 245, B: 245, A: 255}
	}

	err := wails.Run(&options.App{
		Title:         "Entangled VPN",
		Width:         1100,
		Height:        720,
		MinWidth:      720,
		MinHeight:     480,
		DisableResize: false,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: bg,
		Windows: &windows.Options{
			Theme: winTheme,
			CustomTheme: &windows.ThemeSettings{
				DarkModeTitleBar:           windows.RGB(10, 10, 10),
				DarkModeTitleBarInactive:   windows.RGB(10, 10, 10),
				DarkModeTitleText:          windows.RGB(245, 245, 245),
				DarkModeTitleTextInactive:  windows.RGB(138, 138, 138),
				DarkModeBorder:             windows.RGB(28, 28, 28),
				DarkModeBorderInactive:     windows.RGB(24, 24, 24),
				LightModeTitleBar:          windows.RGB(240, 240, 240),
				LightModeTitleBarInactive:  windows.RGB(232, 232, 232),
				LightModeTitleText:         windows.RGB(17, 17, 17),
				LightModeTitleTextInactive: windows.RGB(102, 102, 102),
				LightModeBorder:            windows.RGB(204, 204, 204),
				LightModeBorderInactive:    windows.RGB(208, 208, 208),
			},
		},
		OnStartup:  app.startup,
		OnShutdown: app.shutdown,
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		vpncore.Logger.Printf("App error: %v", err)
		log.Fatal(err)
	}
}
