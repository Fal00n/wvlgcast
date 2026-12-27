<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { data, ui, startMirror, stopMirror, applyPreset, goto } from '../lib/store.svelte'
  import { bitrateNum, codecName, modeName, resolutionName, stateDotClass, stateName, fpsName, sizeName } from '../lib/format'

  let running = $derived(data.status.state === 'mirroring')
  let connecting = $derived(data.status.state === 'connecting')
  let serial = $derived(data.status.serial || data.devices.find((d) => d.state === 'device')?.serial || '')
</script>

<header class="phead">
  <div>
    <h1>Зеркало</h1>
    <p>Запусти трансляцию — откроется окно с экраном телефона. Размер, плавность и звук берутся из настроек.</p>
  </div>
  <div class="acts">
    <button class="btn q sm" onclick={() => goto('settings')}><Icon name="sliders" size="sm" />Настройки</button>
  </div>
</header>

<section class="card hero-card fade-in">
  <div class="card-body hero-top">
    <span class="dot big {stateDotClass(data.status.state)}"></span>
    <div>
      <div class="hero-state">{stateName(data.status.state)}</div>
      <div class="hero-dev">
        {data.status.model || (serial ? 'телефон' : 'нет устройства')}
        {#if data.status.serial} · {data.status.serial}{/if}
        · {modeName(data.status.mode)}
      </div>
    </div>
    <div class="spacer" style="flex:1"></div>
    {#if running}
      <button class="btn danger lg" onclick={() => stopMirror()}><Icon name="stop" size="sm" />Остановить</button>
    {:else}
      <button class="btn solid lg" onclick={() => startMirror(serial)} disabled={connecting || !serial}>
        {#if connecting}<Icon name="refresh" size="sm" cls="spinning" />Подключаюсь…{:else}<Icon name="play" size="sm" />Начать{/if}
      </button>
    {/if}
  </div>

  <div class="card-body" style="border-top:1px solid var(--line)">
    <div class="hero-big">
      <span class={['n', data.status.fps <= 0 && 'idle']}>{Math.round(data.status.fps)}</span>
      <span class="u">кадров в секунду</span>
    </div>
    <div class="kpi-bar mt16"><span style="width:{Math.min(100, (data.status.fps / Math.max(1, data.settings.maxFps || 120)) * 100)}%"></span></div>
  </div>
</section>

<div class="kpis">
  <div class="kpi">
    <div class="kpi-label"><Icon name="monitor" size="sm" />Разрешение</div>
    <div class="kpi-value small">{resolutionName(data.status.resolution)}</div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name="layers" size="sm" />Кодек</div>
    <div class="kpi-value small">{codecName(data.settings.videoCodec)}</div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name="activity" size="sm" />Битрейт</div>
    <div class="kpi-value small">{bitrateNum(data.settings.videoBitRate)}<span class="unit">Мбит/с</span></div>
  </div>
  <div class="kpi">
    <div class="kpi-label"><Icon name="gauge" size="sm" />Предел</div>
    <div class="kpi-value small">{fpsName(data.settings.maxFps)}<span class="unit">FPS</span></div>
  </div>
</div>

<section class="card">
  <div class="card-head">
    <div class="card-title"><Icon name="sliders" size="sm" />Быстрый выбор пресета</div>
    <button class="btn ghost sm spacer" onclick={() => goto('settings')}>Все настройки<Icon name="arrow-right" size="sm" /></button>
  </div>
  <div class="card-body">
    <div class="chips">
      {#each data.presets as p (p.id)}
        <button class={['chip', data.settings.lastPreset === p.id && 'on']} onclick={() => applyPreset(p.id)} disabled={ui.busy}>
          {p.name} · {sizeName(p.settings.maxSize)} · {bitrateNum(p.settings.videoBitRate)}М
        </button>
      {/each}
    </div>
  </div>
</section>
