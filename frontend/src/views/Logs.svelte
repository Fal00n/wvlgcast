<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { data, clearLogs, copyLogs } from '../lib/store.svelte'

  let box: HTMLDivElement | undefined = $state()
  let sticky = $state(true)

  $effect(() => {
    // Прокручиваем вниз, если пользователь и так у конца списка.
    void data.logs.length
    if (box && sticky) box.scrollTop = box.scrollHeight
  })

  function onScroll() {
    if (!box) return
    sticky = box.scrollHeight - box.scrollTop - box.clientHeight < 40
  }
</script>

<header class="phead">
  <div>
    <h1>Журнал</h1>
    <p>Всё, что говорят adb и scrcpy. Пригодится, если картинка не пошла — тут видно причину.</p>
  </div>
  <div class="acts">
    <button class="btn q sm" onclick={() => copyLogs()}><Icon name="copy" size="sm" />Копировать</button>
    <button class="btn q sm" onclick={() => clearLogs()}><Icon name="trash" size="sm" />Очистить</button>
  </div>
</header>

<section class="card">
  <div class="card-head">
    <div class="card-title"><Icon name="terminal" size="sm" />Вывод</div>
    <span class="mini spacer">{data.logs.length} строк</span>
  </div>
  <div class="card-body tight" bind:this={box} onscroll={onScroll} style="max-height:calc(100vh - 280px); overflow:auto">
    {#if data.logs.length === 0}
      <div class="empty"><Icon name="terminal" /><span>Пока пусто. Запусти зеркало — строки появятся сами.</span></div>
    {:else}
      <div class="log">
        {#each data.logs as line, i (i)}
          <div class="log-line">
            <span class="log-time">{line.time}</span>
            <span class="log-lvl {line.level}">{line.level}</span>
            <span class="log-msg">{line.message}</span>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</section>
