package main

import (
	"context"
	"fmt"
	"io/fs"
	"path/filepath"
	"sync"
	"time"

	"github.com/Fal00n/wvlgcast/internal/adb"
	"github.com/Fal00n/wvlgcast/internal/config"
	"github.com/Fal00n/wvlgcast/internal/extractor"
	"github.com/Fal00n/wvlgcast/internal/logging"
	"github.com/Fal00n/wvlgcast/internal/paths"
	"github.com/Fal00n/wvlgcast/internal/presets"
	"github.com/Fal00n/wvlgcast/internal/session"
	"github.com/Fal00n/wvlgcast/internal/types"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// appVersion — версия приложения для интерфейса.
const appVersion = "0.1.0"

// maxAutoRetries — сколько раз пробуем переподключиться при обрыве связи.
const maxAutoRetries = 3

// App — бэкенд приложения, методы которого доступны интерфейсу.
type App struct {
	ctx context.Context

	mu      sync.Mutex
	bins    fs.FS
	binDir  string
	log     *logging.Log
	store   *config.Store
	adb     *adb.Manager
	sess    *session.Session
	status  types.Status
	ready   bool
	initErr string

	// Автопереподключение
	lastSerial     string
	lastSettings   config.Settings
	userStopped    bool
	autoRetry      int
	reconnectTimer *time.Timer
}

// NewApp создаёт приложение с встроенными бинарниками.
func NewApp(bins fs.FS) *App {
	return &App{bins: bins, status: types.Status{State: "idle", Mode: "usb"}}
}

// startup вызывается Wails при запуске приложения.
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	log := logging.New(paths.LogPath(), 500)
	a.log = log
	log.Subscribe(func(line types.LogLine) {
		defer func() { _ = recover() }()
		if a.ctx != nil {
			wailsruntime.EventsEmit(a.ctx, "log", line)
		}
	})
	log.Info("wvlgCast запускается")

	a.store = config.NewStore(paths.SettingsPath())

	binDir, err := extractor.Ensure(a.bins, "bin", paths.BinDir(), log)
	if err != nil {
		a.initErr = "не удалось распаковать компоненты: " + err.Error()
		log.Error("%s", a.initErr)
		a.setStatus(func(s *types.Status) { s.State = "error"; s.Error = a.initErr })
		return
	}
	a.binDir = binDir

	a.adb = adb.New(filepath.Join(binDir, "adb.exe"), log)
	a.sess = session.New(filepath.Join(binDir, "scrcpy.exe"), log)
	a.sess.OnFPS = func(v int) { a.setStatus(func(s *types.Status) { s.Fps = v }) }
	a.sess.OnRes = func(v string) { a.setStatus(func(s *types.Status) { s.Resolution = v }) }
	a.sess.OnExit = a.onSessionExit

	if err := a.adb.StartServer(); err != nil {
		log.Warn("Не удалось запустить сервер adb: %v", err)
	}

	a.mu.Lock()
	a.ready = true
	a.mu.Unlock()
	log.Info("Готово. Компоненты распакованы в %s", binDir)
	a.setStatus(func(s *types.Status) { s.State = "idle"; s.Error = "" })
}

// shutdown вызывается Wails при закрытии приложения.
func (a *App) shutdown(ctx context.Context) {
	a.mu.Lock()
	a.userStopped = true
	if a.reconnectTimer != nil {
		a.reconnectTimer.Stop()
		a.reconnectTimer = nil
	}
	a.mu.Unlock()

	if a.sess != nil && a.sess.Running() {
		a.sess.Stop()
	}
	if a.log != nil {
		a.log.Info("Завершение работы")
		a.log.Close()
	}
}

func (a *App) setStatus(fn func(*types.Status)) {
	a.mu.Lock()
	fn(&a.status)
	st := a.status
	ctx := a.ctx
	a.mu.Unlock()
	if ctx != nil {
		wailsruntime.EventsEmit(ctx, "status", st)
	}
}

func (a *App) requireReady() error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.initErr != "" {
		return fmt.Errorf("%s", a.initErr)
	}
	if !a.ready {
		return fmt.Errorf("приложение ещё инициализируется")
	}
	return nil
}

// onSessionExit вызывается, когда процесс scrcpy завершился.
func (a *App) onSessionExit(err error) {
	if a.sess != nil && a.sess.Running() {
		return
	}

	a.mu.Lock()
	stopped := a.userStopped
	serial := a.lastSerial
	settings := a.lastSettings
	a.mu.Unlock()

	if err == nil {
		if a.log != nil {
			a.log.Info("scrcpy закрыт")
		}
		a.setStatus(func(s *types.Status) { s.State = "idle"; s.Fps = 0 })
		return
	}

	if a.log != nil {
		a.log.Error("scrcpy завершился: %v", err)
	}
	a.setStatus(func(s *types.Status) { s.State = "error"; s.Error = err.Error(); s.Fps = 0 })

	if stopped || !settings.AutoReconnect || serial == "" {
		return
	}
	a.scheduleReconnect()
}

// scheduleReconnect планирует следующую попытку переподключения.
func (a *App) scheduleReconnect() {
	a.mu.Lock()
	if a.userStopped || !a.lastSettings.AutoReconnect || a.lastSerial == "" {
		a.mu.Unlock()
		return
	}
	if a.autoRetry >= maxAutoRetries {
		a.mu.Unlock()
		if a.log != nil {
			a.log.Warn("Переподключение остановлено после %d попыток", maxAutoRetries)
		}
		return
	}
	a.autoRetry++
	n := a.autoRetry
	delay := time.Duration(n) * 2 * time.Second
	if a.reconnectTimer != nil {
		a.reconnectTimer.Stop()
	}
	a.reconnectTimer = time.AfterFunc(delay, a.retryMirror)
	a.mu.Unlock()

	if a.log != nil {
		a.log.Warn("Попытка переподключения %d из %d через %s", n, maxAutoRetries, delay)
	}
}

// retryMirror повторяет запуск трансляции.
func (a *App) retryMirror() {
	a.mu.Lock()
	serial := a.lastSerial
	settings := a.lastSettings
	stopped := a.userStopped
	a.mu.Unlock()

	if stopped || serial == "" || a.sess == nil || a.sess.Running() {
		return
	}
	if a.log != nil {
		a.log.Info("Переподключаюсь к %s", serial)
	}
	a.setStatus(func(s *types.Status) { s.State = "connecting"; s.Error = ""; s.Fps = 0 })

	if err := a.sess.Start(serial, settings); err != nil {
		if a.log != nil {
			a.log.Error("Не удалось переподключиться: %v", err)
		}
		a.setStatus(func(s *types.Status) { s.State = "error"; s.Error = err.Error() })
		a.scheduleReconnect()
		return
	}
	a.setStatus(func(s *types.Status) { s.State = "mirroring" })
}

// pickDevice выбирает рабочее устройство, когда serial не задан.
// Сначала пробует то, которым пользовались в прошлый раз, затем — тот же
// способ подключения, затем остальные. Для каждого устройства проверяет,
// что оно действительно отвечает, чтобы не схватить мёртвый линк.
func (a *App) pickDevice() (string, error) {
	devs, err := a.adb.Devices()
	if err != nil {
		return "", err
	}

	var cands []types.Device
	for _, d := range devs {
		if d.State == "device" {
			cands = append(cands, d)
		}
	}
	if len(cands) == 0 {
		return "", fmt.Errorf("не найдено подключённое устройство")
	}

	s := a.store.Get()
	want := "usb"
	if s.LastMode == "wifi" {
		want = "tcpip"
	}

	seen := map[string]bool{}
	var order []types.Device
	add := func(d types.Device) {
		if !seen[d.Serial] {
			seen[d.Serial] = true
			order = append(order, d)
		}
	}
	for _, d := range cands {
		if d.Serial == s.LastSerial {
			add(d)
		}
	}
	for _, d := range cands {
		if d.Transport == want {
			add(d)
		}
	}
	for _, d := range cands {
		add(d)
	}

	for _, d := range order {
		st, err := a.adb.State(d.Serial)
		if err != nil || st != "device" {
			continue
		}
		if len(order) > 1 && a.log != nil {
			a.log.Info("Выбрано устройство %s (%s)", d.Serial, d.Transport)
		}
		return d.Serial, nil
	}

	if a.log != nil {
		a.log.Warn("Ни одно устройство не ответило, беру %s", order[0].Serial)
	}
	return order[0].Serial, nil
}

// --- Методы, доступные интерфейсу ---

// GetStatus возвращает текущее состояние.
func (a *App) GetStatus() types.Status {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.status
}

// GetSettings возвращает текущие настройки.
func (a *App) GetSettings() config.Settings {
	if a.store == nil {
		return config.Default()
	}
	return a.store.Get()
}

// SaveSettings сохраняет настройки.
func (a *App) SaveSettings(s config.Settings) error {
	if a.store == nil {
		return fmt.Errorf("приложение ещё инициализируется")
	}
	if err := a.store.Set(s); err != nil {
		return err
	}
	if a.log != nil {
		a.log.Info("Настройки сохранены")
	}
	return nil
}

// GetPresets возвращает список пресетов.
func (a *App) GetPresets() []presets.Preset { return presets.List() }

// ApplyPreset применяет пресет к настройкам и сохраняет их.
func (a *App) ApplyPreset(id string) (config.Settings, error) {
	if a.store == nil {
		return config.Default(), fmt.Errorf("приложение ещё инициализируется")
	}
	p, ok := presets.ByID(id)
	if !ok {
		return a.store.Get(), fmt.Errorf("пресет не найден: %s", id)
	}
	cur := a.store.Get()
	applied := p.Settings
	// Пресет задаёт видео и звук, окно/прочее берём из текущих настроек.
	applied.WindowTitle = cur.WindowTitle
	applied.Borderless = cur.Borderless
	applied.Fullscreen = cur.Fullscreen
	applied.AlwaysOnTop = cur.AlwaysOnTop
	applied.StayAwake = cur.StayAwake
	applied.TurnScreenOff = cur.TurnScreenOff
	applied.PrintFPS = cur.PrintFPS
	applied.AutoReconnect = cur.AutoReconnect
	applied.SettingsVersion = cur.SettingsVersion
	applied.SettingsMode = "preset"
	applied.LastPreset = id
	applied.LastMode = cur.LastMode
	applied.LastSerial = cur.LastSerial
	if err := a.store.Set(applied); err != nil {
		return applied, err
	}
	if a.log != nil {
		a.log.Info("Применён пресет: %s", p.Name)
	}
	return applied, nil
}

// ListDevices возвращает подключённые устройства.
func (a *App) ListDevices() ([]types.Device, error) {
	if err := a.requireReady(); err != nil {
		return nil, err
	}
	return a.adb.Devices()
}

// MdnsServices возвращает сервисы, найденные через mDNS.
func (a *App) MdnsServices() ([]types.MdnsService, error) {
	if err := a.requireReady(); err != nil {
		return nil, err
	}
	return a.adb.MdnsServices()
}

// PairDevice сопрягает устройство по адресу и коду.
func (a *App) PairDevice(addr, code string) (string, error) {
	if err := a.requireReady(); err != nil {
		return "", err
	}
	a.log.Info("Сопряжение с %s", addr)
	return a.adb.Pair(addr, code)
}

// ConnectDevice подключается к устройству по адресу.
func (a *App) ConnectDevice(addr string) (string, error) {
	if err := a.requireReady(); err != nil {
		return "", err
	}
	a.log.Info("Подключение к %s", addr)
	return a.adb.Connect(addr)
}

// DisconnectDevice отключает устройство по адресу.
func (a *App) DisconnectDevice(addr string) error {
	if err := a.requireReady(); err != nil {
		return err
	}
	return a.adb.Disconnect(addr)
}

// StartMirror запускает трансляцию для устройства serial.
// Пустая строка — выбрать устройство автоматически.
func (a *App) StartMirror(serial string) error {
	if err := a.requireReady(); err != nil {
		return err
	}
	if a.sess.Running() {
		return fmt.Errorf("трансляция уже запущена")
	}

	if serial == "" {
		picked, err := a.pickDevice()
		if err != nil {
			return err
		}
		serial = picked
	}

	mode := "usb"
	if containsColon(serial) {
		mode = "wifi"
	}

	settings := a.store.Get()
	settings.LastSerial = serial
	settings.LastMode = mode
	_ = a.store.Set(settings)

	a.mu.Lock()
	a.userStopped = false
	a.autoRetry = 0
	a.lastSerial = serial
	a.lastSettings = settings
	if a.reconnectTimer != nil {
		a.reconnectTimer.Stop()
		a.reconnectTimer = nil
	}
	a.mu.Unlock()

	a.setStatus(func(s *types.Status) {
		s.State = "connecting"
		s.Mode = mode
		s.Serial = serial
		s.Fps = 0
		s.Resolution = ""
		s.Error = ""
	})

	if err := a.sess.Start(serial, settings); err != nil {
		a.log.Error("Не удалось запустить scrcpy: %v", err)
		a.setStatus(func(s *types.Status) { s.State = "error"; s.Error = err.Error() })
		return err
	}
	a.setStatus(func(s *types.Status) { s.State = "mirroring" })
	return nil
}

// StopMirror останавливает трансляцию.
func (a *App) StopMirror() error {
	a.mu.Lock()
	a.userStopped = true
	if a.reconnectTimer != nil {
		a.reconnectTimer.Stop()
		a.reconnectTimer = nil
	}
	a.mu.Unlock()

	if a.sess == nil {
		return nil
	}
	a.sess.Stop()
	a.setStatus(func(s *types.Status) { s.State = "idle"; s.Fps = 0 })
	return nil
}

// GetLogs возвращает накопленные строки лога.
func (a *App) GetLogs() []types.LogLine {
	if a.log == nil {
		return nil
	}
	return a.log.Lines()
}

// ClearLogs очищает лог.
func (a *App) ClearLogs() {
	if a.log != nil {
		a.log.Clear()
	}
}

// CopyText кладёт текст в буфер обмена Windows.
func (a *App) CopyText(text string) error {
	if a.ctx == nil {
		return fmt.Errorf("приложение ещё инициализируется")
	}
	wailsruntime.ClipboardSetText(a.ctx, text)
	return nil
}

// Version возвращает версию приложения.
func (a *App) Version() string { return appVersion }

func containsColon(s string) bool {
	for _, r := range s {
		if r == ':' {
			return true
		}
	}
	return false
}
