// Готовит dist/_preview.html: та же сборка, но со заглушкой Wails —
// чтобы смотреть интерфейс в обычном браузере. Запуск после npm run build:
//   node tools/preview.mjs
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')

copyFileSync(join(root, 'tools', 'shim.js'), join(dist, 'assets', '__shim.js'))

let html = readFileSync(join(dist, 'index.html'), 'utf8')
html = html.replace('<title>', '<script src="/assets/__shim.js"></script>\n    <title>')
writeFileSync(join(dist, '_preview.html'), html)

// Рамка 1100x740 — как окно приложения, чтобы смотреть вёрстку при нужной ширине.
// Масштаб подгоняет рамку под ширину окна браузера.
const frame = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>wvlgCast frame</title>
<style>
  html,body{margin:0;background:#1a1a1a;overflow:hidden}
  #f{border:0;display:block}
</style>
</head><body><div id="wrap"><iframe id="f"></iframe></div>
<script>
  var p = new URLSearchParams(location.search);
  var w = parseInt(p.get('w') || '1100', 10);
  var h = parseInt(p.get('h') || '740', 10);
  var s = Math.min(1, 660 / w);
  var wrap = document.getElementById('wrap');
  var f = document.getElementById('f');
  wrap.style.width = w + 'px'; wrap.style.height = h + 'px';
  wrap.style.transform = 'scale(' + s + ')'; wrap.style.transformOrigin = '0 0';
  f.style.width = w + 'px'; f.style.height = h + 'px';
  p.delete('w'); p.delete('h');
  f.src = '/_preview.html' + (p.toString() ? '?' + p : '');
</script>
</body></html>
`
writeFileSync(join(dist, '_frame.html'), frame)
console.log('preview: dist/_preview.html, dist/_frame.html')
