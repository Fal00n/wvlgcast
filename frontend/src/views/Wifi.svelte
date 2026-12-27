<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { data, ui, pairDevice, connectDevice, scanWireless, autoConnect, startMirror } from '../lib/store.svelte'

  let addr = $state('')
  let code = $state('')
  let scanned = $state(false)

  let connServices = $derived(data.mdns.filter((s) => s.service.includes('_adb-tls-connect')))

  async function pair() {
    if (!addr.trim() || !code.trim()) return
    const ok = await pairDevice(addr, code)
    if (ok) {
      addr = ''
      code = ''
      await scan()
    }
  }

  async function scan() {
    await scanWireless()
    scanned = true
  }

  async function findAndConnect() {
    const ok = await autoConnect()
    if (ok) scanned = true
  }
</script>

<header class="phead">
  <div>
    <h1>Подключение по Wi-Fi</h1>
    <p>Телефон в той же сети, что и ПК — и никаких проводов. Сопрягаешься один раз, дальше подключение почти в один клик.</p>
  </div>
</header>

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="list" size="sm" />Что сделать на телефоне</div></div>
  <div class="steps">
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Включи отладку по Wi-Fi</b>
        <span>Параметры разработчика → «Отладка по Wi-Fi». Телефон и ПК должны быть в одной сети.</span>
      </div>
    </div>
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Открой «Сопряжение устройства по коду»</b>
        <span>Там появятся адрес с портом и шестизначный код. Держи это окно открытым.</span>
      </div>
    </div>
    <div class="step">
      <span class="step-n"></span>
      <div class="step-b">
        <b>Перенеси адрес и код сюда</b>
        <span>Один раз сопрягаемся ниже — дальше телефон подключается сам.</span>
      </div>
    </div>
  </div>
</section>

<div class="grid2">
  <section class="card">
    <div class="card-head"><div class="card-title"><Icon name="key" size="sm" />Сопряжение</div></div>
    <div class="card-body stack-sm">
      <label class="field">
        <span class="flabel">АДРЕС С ТЕЛЕФОНА (IP:ПОРТ)</span>
        <input class="input mono" bind:value={addr} placeholder="192.168.1.50:37000" spellcheck="false" />
      </label>
      <label class="field">
        <span class="flabel">КОД СОПРЯЖЕНИЯ</span>
        <input class="input mono" bind:value={code} placeholder="123456" inputmode="numeric" spellcheck="false" onkeydown={(e) => e.key === 'Enter' && pair()} />
      </label>
      <button class="btn solid grow" onclick={pair} disabled={ui.busy || !addr.trim() || !code.trim()}>
        {#if ui.busy}<Icon name="refresh" size="sm" cls="spinning" />Пробую…{:else}<Icon name="key" size="sm" />Сопрячь{/if}
      </button>
      <p class="hint">Адрес и код живут, пока открыто окно сопряжения на телефоне.</p>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <div class="card-title"><Icon name="wifi" size="sm" />Поиск в сети</div>
      <button class="btn q sm spacer" onclick={findAndConnect} disabled={ui.busy}>
        <Icon name="link" size="sm" />Найти и подключить
      </button>
    </div>
    <div class="card-body stack-sm">
      <button class="btn grow" onclick={scan} disabled={ui.busy}>
        <Icon name="refresh" size="sm" />Обновить список
      </button>
      {#if connServices.length === 0}
        <div class="empty" style="padding:18px 8px">
          <Icon name="wifi" />
          <span>{scanned ? 'Пока не видно телефонов. Проверь отладку по Wi-Fi и общую сеть.' : 'Нажми «Обновить список», чтобы найти телефон.'}</span>
        </div>
      {:else}
        <div class="rows">
          {#each connServices as s (s.address)}
            <div class="row">
              <span class="dot live"></span>
              <span class="rname wrap mono sm">{s.address}</span>
              <span class="rspacer"></span>
              <button class="btn sm" onclick={() => connectDevice(s.address)}>Подключить</button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </section>
</div>

{#if data.devices.some((d) => d.transport === 'tcpip' && d.state === 'device')}
  <section class="card">
    <div class="card-head"><div class="card-title"><Icon name="check" size="sm" />Подключено по Wi-Fi</div></div>
    <div class="rows">
      {#each data.devices.filter((d) => d.transport === 'tcpip' && d.state === 'device') as d (d.serial)}
        <div class="row">
          <span class="dot live"></span>
          <span class="rname wrap">{d.model || d.serial}</span>
          <span class="rspacer"></span>
          <span class="rmeta mono">{d.serial}</span>
          <button class="btn solid sm" onclick={() => startMirror(d.serial)}><Icon name="play" size="sm" />Зеркалить</button>
        </div>
      {/each}
    </div>
  </section>
{/if}

<section class="card">
  <div class="card-head"><div class="card-title"><Icon name="info" size="sm" />Если что-то не так</div></div>
  <div class="rows">
    <div class="row">
      <Icon name="alert" size="sm" />
      <span class="rname wrap">Кадры рвутся, картинка замирает</span>
      <span class="rspacer"></span>
      <span class="rmeta">Сеть 5 ГГц и ближе к роутеру помогают сильнее всего.</span>
    </div>
    <div class="row">
      <Icon name="alert" size="sm" />
      <span class="rname wrap">Телефон не находится по mDNS</span>
      <span class="rspacer"></span>
      <span class="rmeta">Выключи на роутере изоляцию клиентов — она прячет устройства друг от друга.</span>
    </div>
    <div class="row">
      <Icon name="alert" size="sm" />
      <span class="rname wrap">После перезагрузки телефона связь пропала</span>
      <span class="rspacer"></span>
      <span class="rmeta">Порт подключения меняется — жми «Найти и подключить» заново.</span>
    </div>
  </div>
</section>
