// Состояние приложения и действия. События Wails приходят сюда, интерфейс читает отсюда.
import { api, errText } from './api'
import { emptySettings, emptyStatus } from './types'
import type { Device, LogLine, MdnsService, Preset, Settings, Status } from './types'

export type View = 'home' | 'usb' | 'wifi' | 'session' | 'settings' | 'logs' | 'about'

export interface Toast {
  id: number
  kind: 'ok' | 'warn' | 'err'
  text: string
}

export const ui = $state({
  view: 'home' as View,
  busy: false,
  ready: false,
  initError: '',
  toasts: [] as Toast[],
})

export const data = $state({
  status: emptyStatus() as Status,
  settings: emptySettings() as Settings,
  presets: [] as Preset[],
  devices: [] as Device[],
  mdns: [] as MdnsService[],
  logs: [] as LogLine[],
})

let toastId = 0

export function notify(kind: Toast['kind'], text: string, ms = 4500) {
  const id = ++toastId
  ui.toasts.push({ id, kind, text })
  setTimeout(() => dismiss(id), ms)
}

export function dismiss(id: number) {
  ui.toasts = ui.toasts.filter((t) => t.id !== id)
}

export function goto(view: View) {
  ui.view = view
}

/** Запуск: первичная загрузка, подписка на события. */
export async function init() {
  api.onStatus((s) => {
    data.status = s
  })
  api.onLog((l) => {
    data.logs.push(l)
    if (data.logs.length > 600) data.logs.splice(0, data.logs.length - 600)
  })

  try {
    const [status, settings, presets, logs] = await Promise.all([
      api.status(),
      api.settings(),
      api.presets(),
      api.logs(),
    ])
    data.status = status
    data.settings = settings
    data.presets = presets
    data.logs = logs
    ui.ready = true
    if (status.state === 'error' && status.error) notify('err', status.error)
    void refreshDevices()
  } catch (e) {
    ui.initError = errText(e)
    notify('err', 'Не удалось запустить: ' + ui.initError)
  }
}

// --- Устройства ------------------------------------------------------------

export async function refreshDevices() {
  try {
    data.devices = await api.devices()
  } catch (e) {
    // Тихо: список устройств может быть недоступен, пока идёт инициализация.
    console.warn('devices:', errText(e))
  }
}

export async function scanWireless() {
  try {
    data.mdns = await api.mdns()
    return data.mdns
  } catch (e) {
    notify('warn', errText(e))
    return []
  }
}

export async function pairDevice(addr: string, code: string): Promise<boolean> {
  ui.busy = true
  try {
    const out = await api.pair(addr.trim(), code.trim())
    notify('ok', out || 'Телефон запомнил этот ПК.')
    return true
  } catch (e) {
    notify('err', 'Сопрячь не вышло: ' + errText(e))
    return false
  } finally {
    ui.busy = false
  }
}

export async function connectDevice(addr: string): Promise<boolean> {
  ui.busy = true
  try {
    const out = await api.connect(addr.trim())
    notify('ok', out || 'Подключено.')
    await refreshDevices()
    return true
  } catch (e) {
    notify('err', 'Подключиться не вышло: ' + errText(e))
    return false
  } finally {
    ui.busy = false
  }
}

/** Автопоиск по Wi-Fi: берём первый сервис подключения из mDNS и подключаемся. */
export async function autoConnect(): Promise<boolean> {
  const list = await scanWireless()
  const conn = list.find((s) => s.service.includes('_adb-tls-connect'))
  if (!conn) {
    notify('warn', 'Телефон пока не виден по Wi-Fi. Проверь отладку по Wi-Fi и общую сеть.')
    return false
  }
  return connectDevice(conn.address)
}

// --- Зеркалирование --------------------------------------------------------

export async function startMirror(serial?: string) {
  ui.busy = true
  try {
    await api.startMirror(serial ?? '')
  } catch (e) {
    notify('err', errText(e))
  } finally {
    ui.busy = false
  }
}

export async function stopMirror() {
  ui.busy = true
  try {
    await api.stopMirror()
  } catch (e) {
    notify('err', errText(e))
  } finally {
    ui.busy = false
  }
}

// --- Настройки -------------------------------------------------------------

export async function applyPreset(id: string) {
  try {
    data.settings = await api.applyPreset(id)
    notify('ok', 'Пресет применён.')
  } catch (e) {
    notify('err', errText(e))
  }
}

export async function persistSettings(s: Settings) {
  data.settings = s
  try {
    await api.saveSettings(s)
  } catch (e) {
    notify('err', 'Не удалось сохранить настройки: ' + errText(e))
  }
}

// --- Журнал ----------------------------------------------------------------

export async function clearLogs() {
  try {
    await api.clearLogs()
    data.logs = []
  } catch (e) {
    notify('err', errText(e))
  }
}

export async function copyLogs() {
  try {
    const text = data.logs.map((l) => `${l.time} [${l.level}] ${l.message}`).join('\n')
    await api.copyText(text)
    notify('ok', 'Журнал скопирован в буфер.')
  } catch (e) {
    notify('err', errText(e))
  }
}
