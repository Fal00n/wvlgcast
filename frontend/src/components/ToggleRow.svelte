<script lang="ts">
  import Icon from './Icon.svelte'

  let {
    label,
    desc = '',
    icon = '',
    checked,
    onchange,
  }: { label: string; desc?: string; icon?: string; checked: boolean; onchange: (v: boolean) => void } = $props()
</script>

<div class="row">
  {#if icon}<Icon name={icon} size="sm" />{/if}
  <div class="abody">
    <span class="rname wrap">{label}</span>
    {#if desc}<span class="rmeta">{desc}</span>{/if}
  </div>
  <span class="rspacer"></span>
  <button class="sw" role="switch" aria-checked={checked} aria-label={label} onclick={() => onchange(!checked)}></button>
</div>
