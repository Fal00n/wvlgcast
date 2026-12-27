#!/usr/bin/env node
// Проверка интерфейса «как пользователь»: открывает окно браузера с собранным
// интерфейсом, щёлкает мышью по всем кнопкам, вводит текст, меняет тему и
// размеры окна, а в конце печатает, что нашлось.
//
//   node tools/e2e/run.mjs                 — полный прогон
//   node tools/e2e/run.mjs --state=mirroring
//   node tools/e2e/run.mjs --scenario=boot,views
//   node tools/e2e/run.mjs --no-build --keep
//
// Отчёт и снимки складываются в tools/e2e/out/<дата>.

import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { connect, findBrowser, launchBrowser, serve } from './cdp.mjs'
import { allOrder, scenarios } from './scenarios.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const frontend = join(repo, 'frontend')
const dist = join(frontend, 'dist')

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a)
    return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true]
  })
)

const want = args.scenario ? String(args.scenario).split(',') : allOrder
const state = args.state ? String(args.state) : 'idle'
const theme = args.theme ? String(args.theme) : 'dark'
const headless = !!args.headless
const keep = !!args.keep
const noBuild = !!args['no-build']

function run(cmd, cmdArgs, cwd) {
  const r = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (r.status !== 0) throw new Error(`${cmd} ${cmdArgs.join(' ')} завершился с кодом ${r.status}`)
}

function nowStamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

const outDir = join(here, 'out', nowStamp() + (state === 'idle' ? '' : '-' + state))
mkdirSync(outDir, { recursive: true })

const problems = []
const notes = []
let step = 0

const env = {
  cdp: null,
  state,
  async shot(name) {
    step++
    const file = join(outDir, String(step).padStart(2, '0') + '-' + name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60) + '.png')
    await env.cdp.screenshot(file)
    return file
  },
  check(ok, message) {
    if (ok) return
    problems.push({ scenario: env.current, message })
    console.log('   ⚠ ' + message)
  },
  current: 'boot',
}

async function main() {
  if (!noBuild) {
    console.log('→ собираю интерфейс')
    run('npm', ['run', 'build'], frontend)
  }
  // Страница для проверки нужна всегда: сборка Wails перезаписывает dist и
  // удаляет её, поэтому шаг не пропускаем даже с --no-build.
  run('node', [join(frontend, 'tools', 'preview.mjs')], frontend)

  const server = await serve(dist)
  const url = server.url(`/_preview.html?state=${state}&theme=${theme}`)
  console.log('→ страница: ' + url)

  const browser = await launchBrowser({ browser: findBrowser(), url, width: 1100, height: 740, headless })
  console.log('→ окно браузера открыто (отладочный порт ' + browser.port + ')')

  let exitCode = 0
  try {
    const cdp = await connect({ port: browser.port, url: 'http://127.0.0.1' })
    env.cdp = cdp
    if (!(await cdp.exists('.app'))) await cdp.waitFor('.app', { timeout: 15000 })

    for (const name of want) {
      const fn = scenarios[name]
      if (!fn) {
        console.log(`\n⚠ неизвестный сценарий: ${name}`)
        problems.push({ scenario: name, message: 'нет такого сценария' })
        continue
      }
      env.current = name
      console.log(`\n■ ${name}`)
      const t0 = Date.now()
      try {
        const note = await fn(env)
        notes.push({ scenario: name, note, ms: Date.now() - t0 })
        console.log(`   ✓ ${note || 'готово'}  (${Date.now() - t0} мс)`)
      } catch (e) {
        problems.push({ scenario: name, message: 'сбой сценария: ' + e.message })
        console.log('   ✗ сбой: ' + e.message)
      }
    }

    // Ошибки, которые накопились в консоли страницы за весь прогон.
    for (const e of env.cdp.consoleErrors) problems.push({ scenario: 'консоль', message: e.text })
    for (const e of env.cdp.pageErrors) problems.push({ scenario: 'страница', message: e })
    for (const e of env.cdp.failedRequests) problems.push({ scenario: 'сеть', message: e.err })
  } catch (e) {
    problems.push({ scenario: 'запуск', message: e.message })
    console.log('✗ ' + e.message)
    exitCode = 1
  } finally {
    if (!keep) await browser.close()
    await server.close()
  }

  const report = { when: new Date().toISOString(), state, theme, scenarios: want, notes, problems, outDir }
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2))

  console.log('\n────────────────────────────────────────')
  console.log(`сценариев: ${notes.length}, замечаний: ${problems.length}`)
  if (problems.length) {
    const byScenario = {}
    for (const p of problems) (byScenario[p.scenario] ||= []).push(p.message)
    for (const [s, list] of Object.entries(byScenario)) {
      console.log(`  [${s}]`)
      for (const m of list.slice(0, 20)) console.log('    − ' + m)
      if (list.length > 20) console.log(`    … ещё ${list.length - 20}`)
    }
    exitCode = exitCode || 1
  } else {
    console.log('Замечаний нет.')
  }
  console.log('снимки и отчёт: ' + outDir)
  if (keep) console.log('окно оставлено открытым — закройте вручную (--keep)')
  process.exit(exitCode)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
