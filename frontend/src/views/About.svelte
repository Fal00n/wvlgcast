<script lang="ts">
  import { onMount } from 'svelte'
  import BrandMark from '../components/BrandMark.svelte'
  import Icon from '../components/Icon.svelte'
  import { api } from '../lib/api'

  let version = $state('0.1.0')
  onMount(async () => {
    try {
      version = await api.version()
    } catch {
      /* версия — не критично */
    }
  })

  const licenses = [
    { name: 'scrcpy', note: 'Apache-2.0 · Genymobile', desc: 'Движок зеркалирования экрана' },
    { name: 'Android platform-tools (adb)', note: 'Apache-2.0 · Google', desc: 'Связь с телефоном, отладка, сеть' },
    { name: 'Wails', note: 'MIT', desc: 'Нативное окно и мост между Go и интерфейсом' },
    { name: 'Svelte', note: 'MIT', desc: 'Интерфейс приложения' },
    { name: 'Onest', note: 'OFL-1.1 · Google Fonts', desc: 'Шрифт интерфейса' },
    { name: 'IBM Plex Mono', note: 'OFL-1.1 · IBM', desc: 'Шрифт для технических подписей' },
  ]
</script>

<header class="phead">
  <div>
    <h1>О программе</h1>
    <p>wvlgCast — маленькая обёртка над adb и scrcpy. Всё нужное уже внутри, ставить ничего не надо.</p>
  </div>
</header>

<section class="card">
  <div class="card-body rowline" style="gap:16px">
    <div class="brand-mark" style="width:52px;height:52px;border-radius:12px">
      <BrandMark size={30} />
    </div>
    <div>
      <div style="font-size:19px;font-weight:600;letter-spacing:-.02em">wvlgCast</div>
      <div class="k">версия {version}</div>
      <div class="hint mt8" style="max-width:52ch">
        Часть домашней экосистемы <b>wvlg</b>. Название, знак и цвета — в её стиле.
      </div>
    </div>
  </div>
</section>

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="box" size="sm" />Что внутри</div></div>
  <div class="rows">
    <div class="row">
      <Icon name="cast" size="sm" />
      <span class="rname wrap">scrcpy и adb зашиты в приложение</span>
      <span class="rspacer"></span>
      <span class="rmeta">распакуются при первом запуске</span>
    </div>
    <div class="row">
      <Icon name="shield" size="sm" />
      <span class="rname wrap">Файлы проверяются по контрольной сумме</span>
      <span class="rspacer"></span>
      <span class="rmeta">SHA-256</span>
    </div>
    <div class="row">
      <Icon name="wifi" size="sm" />
      <span class="rname wrap">Работает и по кабелю, и по Wi-Fi</span>
      <span class="rspacer"></span>
    </div>
  </div>
</section>

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="info" size="sm" />Сторонние компоненты и лицензии</div></div>
  <div>
    {#each licenses as l}
      <div class="lic">
        <b>{l.name} <span class="k">{l.note}</span></b>
        <span>{l.desc}</span>
      </div>
    {/each}
  </div>
</section>
