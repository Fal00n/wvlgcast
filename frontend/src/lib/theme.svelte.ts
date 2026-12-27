// Тема: системная по умолчанию, плюс принудительно светлая или тёмная.
// Выбор хранится в localStorage; авто-режим следит за настройкой Windows.

export type ThemeMode = 'system' | 'light' | 'dark'
export type Resolved = 'light' | 'dark'

const KEY = 'wvlgcast-theme'
const mq = window.matchMedia('(prefers-color-scheme: light)')

function read(): ThemeMode {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
}

function resolve(mode: ThemeMode): Resolved {
  if (mode === 'system') return mq.matches ? 'light' : 'dark'
  return mode
}

function apply() {
  const r = resolve(theme.mode)
  const root = document.documentElement
  const changed = root.dataset.theme !== r
  root.dataset.theme = r
  root.style.colorScheme = r
  // Плавная смена оформления: включаем переходы только на время смены,
  // чтобы они не мешали остальному движению в интерфейсе.
  if (changed) {
    root.classList.add('theme-anim')
    window.setTimeout(() => root.classList.remove('theme-anim'), 260)
  }
}

export const theme = $state({ mode: read() as ThemeMode, resolved: 'dark' as Resolved })

export function setTheme(mode: ThemeMode) {
  theme.mode = mode
  localStorage.setItem(KEY, mode)
  theme.resolved = resolve(mode)
  apply()
}

/** Меняет тему по кругу: системная → светлая → тёмная. */
export function cycleTheme() {
  const order: ThemeMode[] = ['system', 'light', 'dark']
  setTheme(order[(order.indexOf(theme.mode) + 1) % order.length])
}

export function initTheme() {
  theme.resolved = resolve(theme.mode)
  apply()
  mq.addEventListener('change', () => {
    if (theme.mode !== 'system') return
    theme.resolved = resolve('system')
    apply()
  })
}

export function themeLabel(mode: ThemeMode): string {
  return mode === 'light' ? 'Светлая' : mode === 'dark' ? 'Тёмная' : 'Системная'
}
