<script lang="ts">
  import { onMount } from 'svelte'
  import { EventsOn } from '../wailsjs/runtime/runtime.js'
  import { GetStatus } from '../wailsjs/go/main/App.js'

  // Временная заглушка без оформления. Дизайн интерфейса — отдельным этапом.
  let status: any = $state({ state: 'idle', fps: 0, resolution: '', error: '' })

  onMount(async () => {
    status = await GetStatus()
    EventsOn('status', (s: any) => {
      status = s
    })
  })
</script>

<main>
  <h1>wvlgCast</h1>
  <p>Состояние: {status.state}</p>
  {#if status.fps}<p>FPS: {status.fps}</p>{/if}
  {#if status.resolution}<p>Разрешение: {status.resolution}</p>{/if}
  {#if status.error}<p>Ошибка: {status.error}</p>{/if}
</main>
