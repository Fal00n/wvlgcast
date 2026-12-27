// Package config хранит и сохраняет настройки приложения.
package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

// Settings — все настраиваемые параметры.
type Settings struct {
	// Видео
	MaxFPS       int    `json:"maxFps"`       // 0 = без ограничения
	MaxSize      int    `json:"maxSize"`      // 0 = родное разрешение
	VideoBitRate string `json:"videoBitRate"` // "12M"
	VideoCodec   string `json:"videoCodec"`   // h264 | h265 | av1

	// Звук
	Audio        bool   `json:"audio"`
	AudioCodec   string `json:"audioCodec"`   // opus | aac | flac
	AudioBitRate string `json:"audioBitRate"` // "128K"

	// Окно
	WindowTitle string `json:"windowTitle"`
	Borderless  bool   `json:"borderless"`
	Fullscreen  bool   `json:"fullscreen"`
	AlwaysOnTop bool   `json:"alwaysOnTop"`

	// Прочее
	StayAwake     bool `json:"stayAwake"`
	TurnScreenOff bool `json:"turnScreenOff"`
	PrintFPS      bool `json:"printFps"`

	// Надёжность
	AutoReconnect bool `json:"autoReconnect"` // переподключаться при обрыве связи

	// Последнее состояние
	SettingsMode string `json:"settingsMode"` // preset | manual
	LastPreset   string `json:"lastPreset"`
	LastMode     string `json:"lastMode"` // usb | wifi
	LastSerial   string `json:"lastSerial"`

	// Версия схемы настроек — для аккуратного добавления новых полей.
	SettingsVersion int `json:"settingsVersion"`
}

// currentSettingsVersion — текущая версия схемы настроек.
const currentSettingsVersion = 2

// Default возвращает настройки по умолчанию.
func Default() Settings {
	return Settings{
		MaxFPS:        60,
		MaxSize:       1920,
		VideoBitRate:  "12M",
		VideoCodec:    "h264",
		Audio:         true,
		AudioCodec:    "opus",
		AudioBitRate:  "128K",
		WindowTitle:   "wvlgCast",
		StayAwake:     true,
		PrintFPS:      true,
		AutoReconnect: true,
		SettingsMode:  "preset",
		LastPreset:    "smooth60",
		LastMode:      "usb",

		SettingsVersion: currentSettingsVersion,
	}
}

// migrate дополняет настройки значениями по умолчанию для полей,
// которых не было в файле прошлой версии.
func migrate(v Settings) Settings {
	if v.SettingsVersion < 2 {
		v.AutoReconnect = true
	}
	v.SettingsVersion = currentSettingsVersion
	return v
}

// Store — потокобезопасное хранилище настроек с сохранением в файл.
type Store struct {
	mu   sync.RWMutex
	path string
	cur  Settings
}

// NewStore загружает настройки из файла (или берёт значения по умолчанию).
func NewStore(path string) *Store {
	s := &Store{path: path, cur: Default()}
	if data, err := os.ReadFile(path); err == nil {
		var loaded Settings
		if json.Unmarshal(data, &loaded) == nil {
			s.cur = migrate(loaded)
		}
	}
	return s
}

// Get возвращает копию текущих настроек.
func (s *Store) Get() Settings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cur
}

// Set сохраняет новые настройки на диск.
func (s *Store) Set(v Settings) error {
	s.mu.Lock()
	s.cur = v
	data, err := json.MarshalIndent(v, "", "  ")
	s.mu.Unlock()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(s.path, data, 0o644)
}
