<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { data, goto, startMirror, stopMirror, refreshDevices } from '../lib/store.svelte'
  import { codecName, modeName, resolutionName, stateDotClass, stateName, deviceKind } from '../lib/format'

  let connected = $derived(data.devices.filter((d) => d.state === 'device'))
  let primary = $derived(connected[0])
  let running = $derived(data.status.state === 'mirroring')
  let connecting = $derived(data.status.state === 'connecting')
  let active = $derived(running || connecting)
  let mode: 'wifi' | 'usb' = $derived(data.settings.lastMode === 'wifi' ? 'wifi' : 'usb')
</script>

<header class="phead">
  <div>
    <h1>Экран телефона на ПК</h1>
    <p>Подключи телефон — и смотри его экран на мониторе. По кабелю или вовсе без проводов.</p>
  </div>
  <div class="acts">
    <button class="btn q sm" onclick={() => refreshDevices()}>
      <Icon name="refresh" size="sm" />Обновить
    </button>
  </div>
</header>

<section class="card hero-card fade-in">
  <div class="card-body hero-top">
    <span class="dot big {stateDotClass(data.status.state)}"></span>
    <div>
      <div class="hero-state">{stateName(data.status.state)}</div>
      <div class="hero-dev">
        {#if data.status.model || data.status.serial}
          {data.status.model || 'телефон'} · {data.status.serial}
        {:else if primary}
          {primary.model || primary.serial} · {modeName(primary.transport)}
        {:else}
          телефон ещё не подключён
        {/if}
      </div>
    </div>

    <div class="spacer" style="flex:1"></div>

    {#if running}
      <button class="btn danger lg" onclick={() => stopMirror()}>
        <Icon name="stop" size="sm" />Остановить
      </button>
    {:else if primary}
      <button class="btn solid lg" onclick={() => startMirror(primary.serial)} disabled={connecting}>
        {#if connecting}<Icon name="refresh" size="sm" cls="spinning" />Подключаюсь…{:else}<Icon name="play" size="sm" />Запустить зеркало{/if}
      </button>
    {:else}
      <button class="btn solid lg" onclick={() => goto(mode)}>
        <Icon name={mode === 'wifi' ? 'wifi' : 'usb'} size="sm" />Подключить телефон
      </button>
    {/if}
  </div>

  {#if data.status.error}
    <div class="card-foot" style="color:var(--soon)">
      <Icon name="alert" size="sm" />
      <span>{data.status.error}</span>
      <button class="btn q sm" style="margin-left:auto" onclick={() => goto('logs')}>Открыть журнал</button>
    </div>
  {/if}
</section>

<div class="kpis">
  <div class="kpi">
    <div class="kpi-label"><Icon name="gauge" size="sm" />Кадры в секунду</div>
    <div class={['kpi-value', data.status.fps <= 0 && 'idle']}>{Math.round(data.status.fps)}<span class="unit">FPS</span></div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name="monitor" size="sm" />Разрешение</div>
    <div class="kpi-value small">{resolutionName(data.status.resolution)}</div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name="layers" size="sm" />Кодек</div>
    <div class="kpi-value small">{codecName(data.settings.videoCodec)}</div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name={mode === 'wifi' ? 'wifi' : 'usb'} size="sm" />Способ</div>
    <div class="kpi-value small">{modeName(mode)}</div>
  </div>
</div>

<div class="grid2">
  <section class="card">
    <div class="card-head">
      <div class="card-title"><Icon name="link" size="sm" />Способ подключения</div>
      <button class="btn ghost sm spacer" onclick={() => goto(mode)}>Открыть инструкцию<Icon name="arrow-right" size="sm" /></button>
    </div>
    <div class="rows">
      <button class="row" onclick={() => goto('usb')}>
        <Icon name="usb" size="sm" />
        <span class="rname">По кабелю</span>
        <span class="rspacer"></span>
        <span class="rmeta">самая отзывчивая картинка</span>
        <Icon name="arrow-right" size="sm" />
      </button>
      <button class="row" onclick={() => goto('wifi')}>
        <Icon name="wifi" size="sm" />
        <span class="rname">По Wi-Fi</span>
        <span class="rspacer"></span>
        <span class="rmeta">без проводов, по одной сети</span>
        <Icon name="arrow-right" size="sm" />
      </button>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <div class="card-title"><Icon name="phone" size="sm" />Найденные телефоны</div>
      <span class="mini spacer">{connected.length}</span>
    </div>
    {#if connected.length === 0}
      <div class="empty">
        <Icon name="phone" />
        <span>Пока никого нет. Подключи телефон — он появится здесь.</span>
      </div>
    {:else}
      <div class="rows">
        {#each connected as d (d.serial)}
          <div class="row">
            <span class="dot live"></span>
            <span class="rname wrap">{d.model || d.serial}</span>
            <span class="rspacer"></span>
            <span class="rmeta">{deviceKind(d)}</span>
            <button class="btn sm" onclick={() => startMirror(d.serial)}>Зеркалить</button>
          </div>
        {/each}
      </div>
    {/if}
  </section>
</div>
