<script lang="ts">
  import { onMount } from 'svelte'
  import { fly, fade } from 'svelte/transition'
  import Sprite from './components/Sprite.svelte'
  import Icon from './components/Icon.svelte'
  import BrandMark from './components/BrandMark.svelte'
  import Home from './views/Home.svelte'
  import Usb from './views/Usb.svelte'
  import Wifi from './views/Wifi.svelte'
  import Session from './views/Session.svelte'
  import Settings from './views/Settings.svelte'
  import Logs from './views/Logs.svelte'
  import About from './views/About.svelte'
  import { data, ui, goto, init, dismiss, type View } from './lib/store.svelte'
  import { theme, cycleTheme, themeLabel, initTheme } from './lib/theme.svelte'

  // Движение уважает системную настройку «уменьшить анимацию».
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const dur = (ms: number) => (calm ? 0 : ms)

  const nav: { id: View; label: string; icon: string; group?: string }[] = [
    { id: 'home', label: 'Главный', icon: 'home' },
    { id: 'session', label: 'Зеркало', icon: 'cast' },
    { id: 'usb', label: 'По кабелю', icon: 'usb', group: 'Подключение' },
    { id: 'wifi', label: 'По Wi-Fi', icon: 'wifi', group: 'Подключение' },
    { id: 'settings', label: 'Настройки', icon: 'sliders', group: 'Приложение' },
    { id: 'logs', label: 'Журнал', icon: 'terminal', group: 'Приложение' },
    { id: 'about', label: 'О программе', icon: 'info', group: 'Приложение' },
  ]

  const views: Record<View, typeof Home> = { home: Home, usb: Usb, wifi: Wifi, session: Session, settings: Settings, logs: Logs, about: About }
  let Current = $derived(views[ui.view])

  let running = $derived(data.status.state === 'mirroring' || data.status.state === 'connecting')
  let themeIcon = $derived(theme.resolved === 'light' ? 'sun' : 'moon')

  onMount(() => {
    initTheme()
    void init()
  })
</script>

<Sprite />

<div class="app">
  <aside class="side">
    <div class="brand">
      <BrandMark size={30} />
      <div>
        <div class="brand-name">wvlg<b>Cast</b></div>
        <div class="brand-sub">экран телефона</div>
      </div>
    </div>

    <nav class="nav">
      {#each nav as item, i (item.id)}
        {#if item.group && (i === 0 || nav[i - 1].group !== item.group)}
          <div class="nav-label">{item.group}</div>
        {/if}
        <button class={['nav-item', ui.view === item.id && 'active']} onclick={() => goto(item.id)}>
          <Icon name={item.icon} size="sm" />
          <span>{item.label}</span>
          {#if item.id === 'session' && running}
            <span class="dot live badge"></span>
          {/if}
        </button>
      {/each}
    </nav>

    <div class="side-foot">
      <button class="theme-btn" onclick={cycleTheme} title="Поменять оформление">
        <Icon name={themeIcon} size="sm" />
        <span>Оформление</span>
        <span class="label">{themeLabel(theme.mode)}</span>
      </button>
    </div>
  </aside>

  <main class="main">
    {#if ui.initError}
      <div class="content" style="align-content:center; text-align:center">
        <div class="empty">
          <Icon name="alert" size="xl" />
          <b class="muted">Не удалось запустить приложение</b>
          <span class="hint">{ui.initError}</span>
        </div>
      </div>
    {:else if !ui.ready}
      <div class="content">
        <div class="stack" style="padding-top:20px">
          <div class="sk" style="height:34px;width:260px"></div>
          <div class="sk" style="height:120px"></div>
          <div class="kpis">
            <div class="sk" style="height:76px"></div>
            <div class="sk" style="height:76px"></div>
            <div class="sk" style="height:76px"></div>
            <div class="sk" style="height:76px"></div>
          </div>
        </div>
      </div>
    {:else}
      <div class="content">
        <Current />
      </div>
    {/if}
  </main>
</div>

<div class="toasts">
  {#each ui.toasts as t (t.id)}
    <div class="toast {t.kind}" role="status"
         in:fly={{ y: dur(10), duration: dur(220) }}
         out:fade={{ duration: dur(160) }}>
      <Icon name={t.kind === 'ok' ? 'check' : 'alert'} size="sm" />
      <span>{t.text}</span>
      <button class="iconbtn" style="width:22px;height:22px" aria-label="Закрыть" onclick={() => dismiss(t.id)}>
        <Icon name="x" size="sm" />
      </button>
    </div>
  {/each}
</div>
