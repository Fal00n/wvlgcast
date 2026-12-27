// Package presets содержит готовые наборы настроек качества (применяются одним кликом).
package presets

import "github.com/Fal00n/wvlgcast/internal/config"

// Preset — именованный набор параметров видео и звука.
type Preset struct {
	ID       string          `json:"id"`
	Name     string          `json:"name"`
	Desc     string          `json:"desc"`
	Settings config.Settings `json:"settings"`
}

// List возвращает все пресеты.
func List() []Preset {
	base := config.Default()
	mk := func(id, name, desc string, mod func(*config.Settings)) Preset {
		s := base
		mod(&s)
		return Preset{ID: id, Name: name, Desc: desc, Settings: s}
	}

	return []Preset{
		mk("smooth60", "Плавно (60 FPS)", "1920, 12 Мбит, H.264 — надёжно на USB и Wi-Fi",
			func(s *config.Settings) {
				s.MaxFPS, s.MaxSize, s.VideoBitRate, s.VideoCodec = 60, 1920, "12M", "h264"
				s.Audio = true
			}),
		mk("max120", "Максимум FPS (120)", "1440, 40 Мбит, H.264 — для 120 Гц экранов",
			func(s *config.Settings) {
				s.MaxFPS, s.MaxSize, s.VideoBitRate, s.VideoCodec = 120, 1440, "40M", "h264"
				s.Audio = true
			}),
		mk("quality", "Качество", "Родное разрешение, 50 Мбит, H.265 — максимум картинки",
			func(s *config.Settings) {
				s.MaxFPS, s.MaxSize, s.VideoBitRate, s.VideoCodec = 60, 0, "50M", "h265"
				s.Audio = true
			}),
		mk("eco", "Эконом (слабый Wi-Fi)", "1280, 8 Мбит, H.264, без звука — для слабой сети",
			func(s *config.Settings) {
				s.MaxFPS, s.MaxSize, s.VideoBitRate, s.VideoCodec = 60, 1280, "8M", "h264"
				s.Audio = false
			}),
	}
}

// ByID находит пресет по идентификатору.
func ByID(id string) (Preset, bool) {
	for _, p := range List() {
		if p.ID == id {
			return p, true
		}
	}
	return Preset{}, false
}
