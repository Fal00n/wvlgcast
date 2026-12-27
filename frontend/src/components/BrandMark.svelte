<script lang="ts">
  // Фирменный знак wvlgCast: телефон с плеером и волны трансляции.
  let { size = 20 }: { size?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
  <g stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <rect x="14" y="5.8" width="8.8" height="16.4" rx="2.7" />
    <path d="M17 19h2.4" />
    <path d="M7 25h.01" />
    <path d="M7 22.4a2.6 2.6 0 0 1 2.6 2.6" />
    <path d="M7 20a5 5 0 0 1 5 5" />
  </g>
  <path d="M17 11.3 20 13.6 17 15.9Z" fill="currentColor" />
</svg>
