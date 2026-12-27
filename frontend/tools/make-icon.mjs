// Рендерит значок приложения из SVG в build/appicon.png.
// Запуск из папки frontend:  node tools/make-icon.mjs
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const src = join(root, 'frontend', 'src', 'assets', 'logo.svg')
const out = join(root, 'build', 'appicon.png')

const svg = readFileSync(src, 'utf8')
const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1024 } })
writeFileSync(out, resvg.render().asPng())
console.log('written', out)
