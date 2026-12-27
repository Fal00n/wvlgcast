// Package adb управляет вызовами adb: сервер, устройства, mDNS, сопряжение и подключение.
package adb

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"strings"
	"syscall"
	"time"

	"github.com/Fal00n/wvlgcast/internal/logging"
	"github.com/Fal00n/wvlgcast/internal/types"
)

const createNoWindow = 0x08000000

// Manager — обёртка над adb.exe.
type Manager struct {
	adbPath string
	log     *logging.Log
}

// New создаёт менеджер adb.
func New(adbPath string, log *logging.Log) *Manager {
	return &Manager{adbPath: adbPath, log: log}
}

func (m *Manager) run(timeout time.Duration, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, m.adbPath, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	var buf bytes.Buffer
	cmd.Stdout = &buf
	cmd.Stderr = &buf

	err := cmd.Run()
	out := strings.TrimSpace(buf.String())
	if m.log != nil {
		m.log.Info("adb %s -> %s", strings.Join(args, " "), oneline(out))
	}
	if err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			return out, fmt.Errorf("adb %s: превышено время ожидания", strings.Join(args, " "))
		}
		msg := oneline(out)
		if msg == "" {
			msg = err.Error()
		}
		return out, fmt.Errorf("%s", msg)
	}
	return out, nil
}

// StartServer запускает сервер adb.
func (m *Manager) StartServer() error {
	_, err := m.run(20*time.Second, "start-server")
	return err
}

// KillServer останавливает сервер adb.
func (m *Manager) KillServer() error {
	_, err := m.run(10*time.Second, "kill-server")
	return err
}

// Devices возвращает список подключённых устройств.
func (m *Manager) Devices() ([]types.Device, error) {
	out, err := m.run(15*time.Second, "devices", "-l")
	if err != nil {
		return nil, err
	}
	return parseDevices(out), nil
}

// parseDevices разбирает вывод `adb devices -l`.
func parseDevices(out string) []types.Device {
	var devs []types.Device
	for _, line := range strings.Split(out, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "List of devices") || strings.HasPrefix(line, "*") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		d := types.Device{Serial: fields[0], State: fields[1]}
		if strings.Contains(d.Serial, ":") {
			d.Transport = "tcpip"
			d.Address = d.Serial
		} else {
			d.Transport = "usb"
		}
		for _, f := range fields[2:] {
			k, v, ok := strings.Cut(f, ":")
			if !ok {
				continue
			}
			switch k {
			case "model":
				d.Model = v
			case "product":
				d.Product = v
			case "usb":
				d.Transport = "usb"
			}
		}
		devs = append(devs, d)
	}
	return devs
}

// MdnsServices возвращает сервисы, найденные через mDNS.
func (m *Manager) MdnsServices() ([]types.MdnsService, error) {
	out, err := m.run(15*time.Second, "mdns", "services")
	if err != nil {
		return nil, err
	}
	return parseMdns(out), nil
}

// parseMdns разбирает вывод `adb mdns services`.
func parseMdns(out string) []types.MdnsService {
	var svcs []types.MdnsService
	for _, line := range strings.Split(out, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "List of discovered") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 3 {
			continue
		}
		svcs = append(svcs, types.MdnsService{Name: fields[0], Service: fields[1], Address: fields[2]})
	}
	return svcs
}

// State спрашивает у adb состояние конкретного устройства ("device", "offline" и т. п.).
func (m *Manager) State(serial string) (string, error) {
	out, err := m.run(8*time.Second, "-s", serial, "get-state")
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(out), nil
}

// Pair выполняет сопряжение с адресом (ip:port) по коду.
func (m *Manager) Pair(addr, code string) (string, error) {
	return m.run(30*time.Second, "pair", addr, code)
}

// Connect подключается к устройству по адресу (ip:port).
func (m *Manager) Connect(addr string) (string, error) {
	return m.run(20*time.Second, "connect", addr)
}

// Disconnect отключает устройство по адресу.
func (m *Manager) Disconnect(addr string) error {
	_, err := m.run(10*time.Second, "disconnect", addr)
	return err
}

func oneline(s string) string {
	s = strings.ReplaceAll(s, "\r\n", " | ")
	s = strings.ReplaceAll(s, "\n", " | ")
	if len(s) > 300 {
		s = s[:300] + "…"
	}
	return s
}
