<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { data, startMirror, refreshDevices, notify } from '../lib/store.svelte'
  import { deviceKind } from '../lib/format'

  let usbDevs = $derived(data.devices.filter((d) => d.transport === 'usb'))

  async function check() {
    await refreshDevices()
    const found = data.devices.some((d) => d.transport === 'usb' && d.state === 'device')
    const unauth = data.devices.some((d) => d.state === 'unauthorized')
    if (found) notify('ok', 'Телефон на связи. Можно запускать зеркало.')
    else if (unauth) notify('warn', 'Телефон нашёлся, но ждёт разрешения — подтверди на экране телефона.')
    else notify('warn', 'Телефон не видно. Проверь кабель и включённую отладку по USB.')
  }
</script>

<header class="phead">
  <div>
    <h1>Подключение по кабелю</h1>
    <p>Самый надёжный способ: задержка минимальна, картинка стабильнее. Нужен кабель, который передаёт данные, а не только заряжает.</p>
  </div>
  <div class="acts">
    <button class="btn q sm" onclick={() => refreshDevices()}>
      <Icon name="refresh" size="sm" />Обновить
    </button>
  </div>
</header>

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="list" size="sm" />Что сделать на телефоне</div></div>
  <div class="steps">
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Включи режим разработчика</b>
        <span>Настройки → О телефоне → семь раз подряд по «Номер сборки».</span>
      </div>
    </div>
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Включи отладку по USB</b>
        <span>Настройки → Параметры разработчика → «Отладка по USB».</span>
      </div>
    </div>
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Воткни кабель в ПК</b>
        <span>Подойдёт любой порт. Если ничего не происходит — дело в кабеле, поменяй его.</span>
      </div>
    </div>
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Разреши доступ</b>
        <span>На телефоне выскочит окно «Разрешить отладку по USB?» — поставь галочку и нажми «Разрешить».</span>
      </div>
    </div>
  </div>
  <div class="card-foot">
    <button class="btn" onclick={check}><Icon name="check" size="sm" />Проверить подключение</button>
    <span class="hint">Если видишь «ждёт разрешения» — посмотри в окно телефона.</span>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <div class="card-title"><Icon name="phone" size="sm" />Телефоны по кабелю</div>
    <span class="mini spacer">{usbDevs.length}</span>
  </div>
  {#if usbDevs.length === 0}
    <div class="empty">
      <Icon name="usb" />
      <span>Ни одного телефона по кабелю. Следуй шагам выше.</span>
    </div>
  {:else}
    <div class="rows">
      {#each usbDevs as d (d.serial)}
        <div class="row">
          <span class="dot {d.state === 'device' ? 'live' : 'warn'}"></span>
          <span class="rname wrap">{d.model || d.serial}</span>
          <span class="rspacer"></span>
          <span class="rmeta">{deviceKind(d)}</span>
          {#if d.state === 'device'}
            <button class="btn solid sm" onclick={() => startMirror(d.serial)}><Icon name="play" size="sm" />Зеркалить</button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</section>
