// Общие типы, которыми обменивается бэкенд (Go) и интерфейс.

export interface Status {
  state: string // idle | connecting | mirroring | error
  mode: string // usb | wifi
  serial: string
  model: string
  fps: number
  resolution: string
  error: string
}

export interface Settings {
  maxFps: number
  maxSize: number
  videoBitRate: string
  videoCodec: string
  audio: boolean
  audioCodec: string
  audioBitRate: string
  windowTitle: string
  borderless: boolean
  fullscreen: boolean
  alwaysOnTop: boolean
  stayAwake: boolean
  turnScreenOff: boolean
  printFps: boolean
  autoReconnect: boolean
  settingsMode: string // preset | manual
  lastPreset: string
  lastMode: string
  lastSerial: string
  settingsVersion: number
}

export interface Preset {
  id: string
  name: string
  desc: string
  settings: Settings
}

export interface Device {
  serial: string
  state: string
  model: string
  product: string
  transport: string
  address: string
}

export interface MdnsService {
  name: string
  service: string
  address: string
}

export interface LogLine {
  time: string
  level: string
  message: string
}

export function emptyStatus(): Status {
  return { state: 'idle', mode: 'usb', serial: '', model: '', fps: 0, resolution: '', error: '' }
}

export function emptySettings(): Settings {
  return {
    maxFps: 60,
    maxSize: 1920,
    videoBitRate: '12M',
    videoCodec: 'h264',
    audio: true,
    audioCodec: 'opus',
    audioBitRate: '128K',
    windowTitle: 'wvlgCast',
    borderless: false,
    fullscreen: false,
    alwaysOnTop: false,
    stayAwake: true,
    turnScreenOff: false,
    printFps: true,
    autoReconnect: true,
    settingsMode: 'preset',
    lastPreset: 'smooth60',
    lastMode: 'usb',
    lastSerial: '',
    settingsVersion: 2,
  }
}
