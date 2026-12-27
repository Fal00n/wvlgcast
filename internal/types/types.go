// Package types содержит общие типы, которыми обмениваются бэкенд и интерфейс.
package types

// Device — подключённое устройство из `adb devices -l`.
type Device struct {
	Serial    string `json:"serial"`
	State     string `json:"state"`     // device | unauthorized | offline
	Model     string `json:"model"`     // SM-S948B
	Product   string `json:"product"`   // m3qxxx
	Transport string `json:"transport"` // usb | tcpip
	Address   string `json:"address"`   // для tcpip: ip:port
}

// MdnsService — сервис, найденный через `adb mdns services`.
type MdnsService struct {
	Name    string `json:"name"`
	Service string `json:"service"` // _adb-tls-pairing._tcp | _adb-tls-connect._tcp
	Address string `json:"address"` // ip:port
}

// Status — текущее состояние приложения для интерфейса.
type Status struct {
	State      string `json:"state"` // idle | connecting | mirroring | error
	Mode       string `json:"mode"`  // usb | wifi
	Serial     string `json:"serial"`
	Model      string `json:"model"`
	Fps        int    `json:"fps"`
	Resolution string `json:"resolution"`
	Error      string `json:"error"`
}

// LogLine — одна строка лога.
type LogLine struct {
	Time    string `json:"time"`
	Level   string `json:"level"`
	Message string `json:"message"`
}
