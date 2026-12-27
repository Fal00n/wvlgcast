// Разовый инструмент: рендерит произвольный SVG в PNG.
// Запуск из папки frontend:  node tools/svg2png.mjs <in.svg> <out.png> [width]
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync } from 'node:fs'

const [, , inPath, outPath, width] = process.argv
const svg = readFileSync(inPath, 'utf8')
const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: Number(width || 1024) } })
writeFileSync(outPath, resvg.render().asPng())
console.log('written', outPath)
