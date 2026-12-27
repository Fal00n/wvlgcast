// Человекочитаемые подписи для значений из бэкенда.

import type { Device } from './types'

export function codecName(v: string): string {
  switch (v) {
    case 'h264': return 'H.264'
    case 'h265': return 'H.265'
    case 'av1': return 'AV1'
    default: return v || '—'
  }
}

export function audioCodecName(v: string): string {
  switch (v) {
    case 'opus': return 'Opus'
    case 'aac': return 'AAC'
    case 'flac': return 'FLAC'
    default: return v || '—'
  }
}

export function modeName(m: string): string {
  return m === 'wifi' ? 'По Wi-Fi' : 'По кабелю'
}

export function modeIcon(m: string): string {
  return m === 'wifi' ? 'wifi' : 'usb'
}

export function stateName(s: string): string {
  switch (s) {
    case 'connecting': return 'Подключаюсь…'
    case 'mirroring': return 'Трансляция идёт'
    case 'error': return 'Не получилось'
    default: return 'Готово к запуску'
  }
}

export function stateDotClass(s: string): string {
  switch (s) {
    case 'mirroring': return 'live'
    case 'connecting': return 'warn'
    case 'error': return 'warn'
    default: return 'off'
  }
}

export function stateMiniClass(s: string): string {
  switch (s) {
    case 'mirroring': return 'on'
    case 'connecting': return 'run'
    case 'error': return 'warn'
    default: return 'off'
  }
}

/** '12M' → 12 (число мегабит для ползунка). */
export function bitrateNum(v: string): number {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 12
}

/** 12 → '12M'. */
export function bitrateStr(n: number): string {
  return `${Math.round(n)}M`
}

export function sizeName(n: number): string {
  return n > 0 ? `${n}p` : 'родное'
}

export function fpsName(n: number): string {
  return n > 0 ? `${n}` : 'без ограничений'
}

export function resolutionName(s: string): string {
  return s ? s : '—'
}

export function deviceTitle(d: Device): string {
  return d.model ? d.model : d.serial
}

export function deviceKind(d: Device): string {
  if (d.state !== 'device') {
    return d.state === 'unauthorized' ? 'ждёт разрешения' : d.state
  }
  return d.transport === 'tcpip' ? 'по Wi-Fi' : 'по кабелю'
}
