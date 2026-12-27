<script lang="ts">
  // Фирменный знак wvlgCast: знак wvlg с телефоном. Берём тот же файл,
  // что и для значка приложения, чтобы картинки не расходились.
  import logo from '../assets/logo.svg?raw'

  let { size = 20 }: { size?: number } = $props()
</script>

<span class="brandmark" style="width:{size}px;height:{size}px" aria-hidden="true">{@html logo}</span>
