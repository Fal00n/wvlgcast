<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import ToggleRow from '../components/ToggleRow.svelte'
  import { data, ui, applyPreset, persistSettings } from '../lib/store.svelte'
  import { theme, setTheme, themeLabel } from '../lib/theme.svelte'
  import { audioCodecName, bitrateNum, codecName, sizeName } from '../lib/format'

  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let saved = $state(false)

  function schedule() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(async () => {
      await persistSettings({ ...data.settings })
      saved = true
      setTimeout(() => (saved = false), 1600)
    }, 400)
  }

  function setQuality(patch: Partial<typeof data.settings>) {
    Object.assign(data.settings, patch, { settingsMode: 'manual' })
    schedule()
  }
  function setOpt(patch: Partial<typeof data.settings>) {
    Object.assign(data.settings, patch)
    schedule()
  }
  function setMode(m: 'preset' | 'manual') {
    data.settings.settingsMode = m
    persistSettings({ ...data.settings })
  }
  function pickPreset(id: string) {
    void applyPreset(id)
  }
  function onNum(e: Event, fn: (n: number) => void) {
    fn(Number((e.currentTarget as HTMLInputElement).value))
  }

  let mode = $derived(data.settings.settingsMode === 'manual' ? 'manual' : 'preset')
  const fpsChoices = [
    { v: 30, l: '30' }, { v: 60, l: '60' }, { v: 90, l: '90' }, { v: 120, l: '120' }, { v: 0, l: 'Максимум' },
  ]
  const sizeChoices = [
    { v: 0, l: 'Родное' }, { v: 1920, l: '1920' }, { v: 1600, l: '1600' }, { v: 1280, l: '1280' }, { v: 1080, l: '1080' }, { v: 720, l: '720' },
  ]
</script>

<header class="phead">
  <div>
    <h1>Настройки</h1>
    <p>Выбери готовый пресет одним кликом или разложи всё по полочкам вручную. Изменения сохраняются сами.</p>
  </div>
  <div class="acts">
    {#if saved}<span class="mini on"><Icon name="check" size="sm" />сохранено</span>{/if}
  </div>
</header>

<section class="card">
  <div class="card-head">
    <div class="card-title"><Icon name="sliders" size="sm" />Качество картинки</div>
    <span class="k spacer">{mode === 'preset' ? 'простой режим' : 'тонкая настройка'}</span>
  </div>
  <div class="card-body">
    <div class="seg grow" role="group" aria-label="Способ настройки">
      <button aria-pressed={mode === 'preset'} onclick={() => setMode('preset')}>Пресеты</button>
      <button aria-pressed={mode === 'manual'} onclick={() => setMode('manual')}>Вручную</button>
    </div>
  </div>

  {#if mode === 'preset'}
    <div class="card-body" style="border-top:1px solid var(--line)">
      <div class="grid2">
        {#each data.presets as p (p.id)}
          <button class={['preset', data.settings.lastPreset === p.id && 'on']} onclick={() => pickPreset(p.id)} disabled={ui.busy}>
            <div class="preset-head">
              <span class="preset-name">{p.name}</span>
              <Icon name="check" size="sm" cls="pick" />
            </div>
            <span class="preset-desc">{p.desc}</span>
            <div class="preset-facts">
              <span class="mini">{sizeName(p.settings.maxSize)}</span>
              <span class="mini">{bitrateNum(p.settings.videoBitRate)} Мбит</span>
              <span class="mini">{codecName(p.settings.videoCodec)}</span>
              <span class="mini">{p.settings.audio ? 'со звуком' : 'без звука'}</span>
            </div>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="grid2" style="padding:16px">
      <section class="card">
        <div class="card-head"><div class="card-title"><Icon name="film" size="sm" />Видео</div></div>
        <div class="card-body stack-sm">
          <div class="field">
            <span class="flabel">ЧАСТОТА КАДРОВ</span>
            <div class="seg grow">
              {#each fpsChoices as c (c.v)}
                <button aria-pressed={data.settings.maxFps === c.v} onclick={() => setQuality({ maxFps: c.v })}>{c.l}</button>
              {/each}
            </div>
          </div>
          <div class="field">
            <span class="flabel">РАЗРЕШЕНИЕ</span>
            <div class="sel">
              <select class="input" value={data.settings.maxSize} onchange={(e) => setQuality({ maxSize: Number((e.currentTarget as HTMLSelectElement).value) })}>
                {#each sizeChoices as c (c.v)}<option value={c.v}>{c.l}</option>{/each}
              </select>
              <Icon name="chevron-down" size="sm" />
            </div>
          </div>
          <div class="field">
            <span class="flabel">БИТРЕЙТ · {bitrateNum(data.settings.videoBitRate)} МБИТ/С</span>
            <input type="range" min="2" max="100" step="1" value={bitrateNum(data.settings.videoBitRate)}
              oninput={(e) => setQuality({ videoBitRate: `${(e.currentTarget as HTMLInputElement).value}M` })} />
          </div>
          <div class="field">
            <span class="flabel">ВИДЕОКОДЕК</span>
            <div class="seg grow">
              <button aria-pressed={data.settings.videoCodec === 'h264'} onclick={() => setQuality({ videoCodec: 'h264' })}>H.264</button>
              <button aria-pressed={data.settings.videoCodec === 'h265'} onclick={() => setQuality({ videoCodec: 'h265' })}>H.265</button>
              <button aria-pressed={data.settings.videoCodec === 'av1'} onclick={() => setQuality({ videoCodec: 'av1' })}>AV1</button>
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div class="card-title"><Icon name="volume" size="sm" />Звук</div></div>
        <div class="rows">
          <ToggleRow label="Передавать звук с телефона" desc="Звук пойдёт на колонки ПК" icon="volume" checked={data.settings.audio} onchange={(v) => setQuality({ audio: v })} />
          {#if data.settings.audio}
            <div class="row">
              <div class="abody" style="flex:1">
                <span class="flabel">КОДЕК · {audioCodecName(data.settings.audioCodec)}</span>
                <div class="seg grow">
                  <button aria-pressed={data.settings.audioCodec === 'opus'} onclick={() => setQuality({ audioCodec: 'opus' })}>Opus</button>
                  <button aria-pressed={data.settings.audioCodec === 'aac'} onclick={() => setQuality({ audioCodec: 'aac' })}>AAC</button>
                  <button aria-pressed={data.settings.audioCodec === 'flac'} onclick={() => setQuality({ audioCodec: 'flac' })}>FLAC</button>
                </div>
              </div>
            </div>
            <div class="row">
              <div class="abody" style="flex:1">
                <span class="flabel">БИТРЕЙТ ЗВУКА · {parseInt(data.settings.audioBitRate) || 128} КБИТ/С</span>
                <input type="range" min="64" max="320" step="16" value={parseInt(data.settings.audioBitRate) || 128}
                  oninput={(e) => setQuality({ audioBitRate: `${(e.currentTarget as HTMLInputElement).value}K` })} />
              </div>
            </div>
          {/if}
        </div>
      </section>
    </div>
  {/if}
</section>

<div class="grid2">
  <section class="card">
    <div class="card-head"><div class="card-title"><Icon name="monitor" size="sm" />Окно трансляции</div></div>
    <div class="rows">
      <div class="row">
        <Icon name="pen" size="sm" />
        <div class="abody" style="flex:1">
          <span class="rname">Заголовок окна</span>
          <input class="input" value={data.settings.windowTitle} placeholder="wvlgCast"
            oninput={(e) => setOpt({ windowTitle: (e.currentTarget as HTMLInputElement).value })} />
        </div>
      </div>
      <ToggleRow label="Без рамки" desc="Только картинка, без заголовка и кнопок" icon="box" checked={data.settings.borderless} onchange={(v) => setOpt({ borderless: v })} />
      <ToggleRow label="На весь экран" desc="Окно займёт весь монитор" icon="monitor" checked={data.settings.fullscreen} onchange={(v) => setOpt({ fullscreen: v })} />
      <ToggleRow label="Поверх остальных окон" desc="Не потеряется за другими программами" icon="layers" checked={data.settings.alwaysOnTop} onchange={(v) => setOpt({ alwaysOnTop: v })} />
    </div>
  </section>

  <section class="card">
    <div class="card-head"><div class="card-title"><Icon name="power" size="sm" />Поведение</div></div>
    <div class="rows">
      <ToggleRow label="Не гасить экран телефона" desc="Телефон не уйдёт в сон, пока идёт трансляция" icon="eye" checked={data.settings.stayAwake} onchange={(v) => setOpt({ stayAwake: v })} />
      <ToggleRow label="Гасить экран телефона" desc="Экран телефона гаснет, на ПК картинка остаётся" icon="moon" checked={data.settings.turnScreenOff} onchange={(v) => setOpt({ turnScreenOff: v })} />
      <ToggleRow label="Показывать кадры в секунду" desc="Пишет FPS в журнал, чтобы видеть плавность" icon="gauge" checked={data.settings.printFps} onchange={(v) => setOpt({ printFps: v })} />
      <ToggleRow label="Переподключаться при обрыве" desc="Если связь прервётся, приложение само попробует снова" icon="refresh" checked={data.settings.autoReconnect} onchange={(v) => setOpt({ autoReconnect: v })} />
    </div>
  </section>
</div>

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="sliders" size="sm" />Общие</div></div>
  <div class="rows">
    <div class="row">
      <Icon name="sun" size="sm" />
      <div class="abody">
        <span class="rname wrap">Оформление</span>
        <span class="rmeta">Сейчас: {themeLabel(theme.resolved)}</span>
      </div>
      <span class="rspacer"></span>
      <div class="seg">
        <button aria-pressed={theme.mode === 'system'} onclick={() => setTheme('system')}>Системная</button>
        <button aria-pressed={theme.mode === 'light'} onclick={() => setTheme('light')}>Светлая</button>
        <button aria-pressed={theme.mode === 'dark'} onclick={() => setTheme('dark')}>Тёмная</button>
      </div>
    </div>
  </div>
</section>
