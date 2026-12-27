<script lang="ts">
  // Значок из общего набора (Sprite.svelte). Размер — через класс.
  let {
    name,
    size = '',
    cls = '',
  }: { name: string; size?: '' | 'sm' | 'lg' | 'xl'; cls?: string } = $props()
</script>

<svg class="ic {size} {cls}" aria-hidden="true" focusable="false"><use href="#i-{name}" /></svg>
