// Тонкая обёртка над сгенерированными биндингами Wails.
// Здесь же — типы событий, чтобы интерфейс не зависел от сгенерированных классов.
import * as Go from '../../wailsjs/go/main/App.js'
import { EventsOn } from '../../wailsjs/runtime/runtime.js'
import type { Device, LogLine, MdnsService, Preset, Settings, Status } from './types'

export function errText(e: unknown): string {
  if (!e) return 'неизвестная ошибка'
  if (typeof e === 'string') return e
  if (e instanceof Error) return e.message
  return String(e)
}

export const api = {
  status: () => Go.GetStatus() as unknown as Promise<Status>,
  settings: () => Go.GetSettings() as unknown as Promise<Settings>,
  saveSettings: (s: Settings) => Go.SaveSettings(s as never) as Promise<void>,
  presets: () => Go.GetPresets() as unknown as Promise<Preset[]>,
  applyPreset: (id: string) => Go.ApplyPreset(id) as unknown as Promise<Settings>,

  devices: () => Go.ListDevices() as unknown as Promise<Device[]>,
  mdns: () => Go.MdnsServices() as unknown as Promise<MdnsService[]>,
  pair: (addr: string, code: string) => Go.PairDevice(addr, code) as Promise<string>,
  connect: (addr: string) => Go.ConnectDevice(addr) as Promise<string>,
  disconnect: (addr: string) => Go.DisconnectDevice(addr) as Promise<void>,

  startMirror: (serial: string) => Go.StartMirror(serial) as Promise<void>,
  stopMirror: () => Go.StopMirror() as Promise<void>,

  logs: () => Go.GetLogs() as unknown as Promise<LogLine[]>,
  clearLogs: () => Go.ClearLogs() as Promise<void>,

  copyText: (text: string) => Go.CopyText(text) as Promise<void>,
  version: () => Go.Version() as Promise<string>,

  onStatus: (fn: (s: Status) => void) => EventsOn('status', fn as (...data: any[]) => void),
  onLog: (fn: (l: LogLine) => void) => EventsOn('log', fn as (...data: any[]) => void),
}
