// Небольшая оснастка для проверки интерфейса «как пользователь»:
// настоящий браузер, настоящие щелчки мышью и ввод с клавиатуры,
// снимки экрана и сбор ошибок из консоли.
//
// Зависимостей нет: WebSocket и fetch есть в самом Node, статику отдаём
// своим сервером, браузер запускаем с открытым отладочным портом.

import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// --- Статика ---------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.map': 'application/json; charset=utf-8',
}

/** Отдаёт каталог с собранным интерфейсом на свободном порту. */
export function serve(root) {
  const base = resolve(root)
  const srv = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      if (path === '/' || path === '') path = '/_preview.html'
      const file = resolve(join(base, normalize(path).replace(/^[/\\]+/, '')))
      if (file !== base && !file.startsWith(base + sep)) {
        res.writeHead(403).end('нет доступа')
        return
      }
      const body = await readFile(file)
      res.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store',
      })
      res.end(body)
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('не найдено')
    }
  })
  return new Promise((ok) => {
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      ok({ port, url: (p = '/') => `http://127.0.0.1:${port}${p}`, close: () => new Promise((r) => srv.close(r)) })
    })
  })
}

// --- Браузер ---------------------------------------------------------------

const BROWSERS = [
  process.env.E2E_BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
].filter(Boolean)

export function findBrowser() {
  for (const p of BROWSERS) if (existsSync(p)) return p
  throw new Error('не нашёл Chromium-браузер (Edge или Chrome). Укажите путь в переменной E2E_BROWSER.')
}

/**
 * Запускает браузер окном нужного размера и возвращает порт отладки.
 * Порт берём из файла DevToolsActivePort — так надёжнее, чем угадывать номер.
 */
export async function launchBrowser({ browser, url, width = 1100, height = 740, headless = false, profileDir }) {
  const dir = profileDir || join(tmpdir(), 'wvlgcast-e2e-' + process.pid)
  mkdirSync(dir, { recursive: true })
  const args = [
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    '--user-data-dir=' + dir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--window-size=' + width + ',' + height,
    '--window-position=60,60',
    '--hide-crash-restore-bubble',
    '--start-maximized=false',
  ]
  if (headless) args.push('--headless=new', '--disable-gpu')
  args.push(url)

  const child = spawn(browser, args, { stdio: 'ignore', windowsHide: false })

  const portFile = join(dir, 'DevToolsActivePort')
  const deadline = Date.now() + 30000
  let port = 0
  while (Date.now() < deadline) {
    if (existsSync(portFile)) {
      const content = (await readFile(portFile, 'utf8')).split('\n')
      port = parseInt(content[0], 10)
      if (port > 0) break
    }
    if (child.exitCode !== null) throw new Error('браузер закрылся сразу после запуска')
    await sleep(150)
  }
  if (!port) throw new Error('браузер не открыл отладочный порт')

  return { child, port, close: () => { try { child.kill() } catch {} } }
}

// --- Клиент DevTools Protocol ---------------------------------------------

export class Cdp {
  constructor(ws) {
    this.ws = ws
    this._id = 0
    this._pending = new Map()
    this._listeners = new Map()
    this.consoleErrors = []
    this.pageErrors = []
    this.failedRequests = []
    ws.addEventListener('message', (ev) => this._onMessage(ev.data))
    ws.addEventListener('close', () => {
      for (const { reject } of this._pending.values()) reject(new Error('браузер закрыл соединение'))
      this._pending.clear()
    })
  }

  _onMessage(raw) {
    let msg
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString())
    } catch {
      return
    }
    if (msg.id && this._pending.has(msg.id)) {
      const { resolve: ok, reject } = this._pending.get(msg.id)
      this._pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message + (msg.error.data ? ' — ' + msg.error.data : '')))
      else ok(msg.result)
      return
    }
    if (msg.method) {
      for (const fn of this._listeners.get(msg.method) || []) fn(msg.params)
    }
  }

  send(method, params = {}) {
    const id = ++this._id
    return new Promise((ok, reject) => {
      this._pending.set(id, { resolve: ok, reject })
      try {
        this.ws.send(JSON.stringify({ id, method, params }))
      } catch (e) {
        this._pending.delete(id)
        reject(e)
      }
    })
  }

  on(method, fn) {
    if (!this._listeners.has(method)) this._listeners.set(method, [])
    this._listeners.get(method).push(fn)
    return () => {
      const arr = this._listeners.get(method) || []
      const i = arr.indexOf(fn)
      if (i >= 0) arr.splice(i, 1)
    }
  }

  // --- страница ---

  async eval(expression, { awaitPromise = true } = {}) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
      userGesture: true,
      includeCommandLineAPI: false,
    })
    if (r.exceptionDetails) {
      const d = r.exceptionDetails
      throw new Error('ошибка в странице: ' + ((d.exception && d.exception.description) || d.text))
    }
    return r.result ? r.result.value : undefined
  }

  /** Ждёт появления элемента (или истинного значения выражения). */
  async waitFor(selector, { timeout = 10000, index = 0 } = {}) {
    const needle = JSON.stringify(selector)
    const deadline = Date.now() + timeout
    while (Date.now() < deadline) {
      const ok = await this.eval(
        `document.querySelectorAll(${needle})[${index}] ? true : false`
      ).catch(() => false)
      if (ok) return true
      await sleep(80)
    }
    throw new Error('не дождался элемента: ' + selector)
  }

  async exists(selector, index = 0) {
    return (await this.eval(`!!document.querySelectorAll(${JSON.stringify(selector)})[${index}]`)) === true
  }

  async text(selector, index = 0) {
    return this.eval(
      `(function(){var el=document.querySelectorAll(${JSON.stringify(selector)})[${index}];return el?el.textContent.replace(/\\s+/g,' ').trim():null})()`
    )
  }

  // --- мышь и клавиатура ---

  async _center(selector, { index = 0, scroll = true } = {}) {
    const box = await this.eval(`(function(){
      var el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!el) return null;
      ${scroll ? "el.scrollIntoView({ block: 'center', inline: 'center' });" : ''}
      var r = el.getBoundingClientRect();
      var st = getComputedStyle(el);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height,
               display: st.display, visibility: st.visibility, opacity: st.opacity };
    })()`)
    if (!box) throw new Error('нет элемента: ' + selector + ' #' + index)
    if (box.w < 1 || box.h < 1) throw new Error('элемент схлопнут (0×0): ' + selector + ' #' + index)
    return box
  }

  async hover(selector, opts) {
    const b = await this._center(selector, opts)
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b.x, y: b.y, button: 'none', buttons: 0 })
    return b
  }

  async click(selector, { index = 0, double = false, delay = 45 } = {}) {
    const b = await this.hover(selector, { index })
    const common = { x: b.x, y: b.y, button: 'left', buttons: 1, clickCount: double ? 2 : 1 }
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...common })
    await sleep(delay)
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...common, buttons: 0 })
    return b
  }

  async clickAt(x, y, { double = false } = {}) {
    const common = { x, y, button: 'left', buttons: 1, clickCount: double ? 2 : 1 }
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...common })
    await sleep(40)
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...common, buttons: 0 })
  }

  async fill(selector, value, { index = 0 } = {}) {
    await this.click(selector, { index })
    await this.eval(`(function(){
      var el = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      el.focus();
      if (el.setSelectionRange) el.setSelectionRange(0, el.value.length);
      else if (el.select) el.select();
    })()`)
    await this.press('Delete')
    if (value) await this.send('Input.insertText', { text: value })
    return value
  }

  async press(key) {
    const KEYS = {
      Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
      Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
      Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
      Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
      Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
      ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
      ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
      ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
      ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
      Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
      End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
    }
    const d = KEYS[key] || { key, code: key, windowsVirtualKeyCode: 0 }
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...d })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...d })
  }

  async scroll(dy, selector) {
    const b = selector ? await this._center(selector) : await this.eval('({ x: innerWidth / 2, y: innerHeight / 2 })')
    await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: b.x, y: b.y, deltaX: 0, deltaY: dy })
  }

  // --- вид ---

  async resize(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await sleep(120)
  }

  async resetResize() {
    await this.send('Emulation.clearDeviceMetricsOverride')
    await sleep(120)
  }

  async screenshot(file, { clip, scale } = {}) {
    const params = { format: 'png', captureBeyondViewport: false }
    if (clip) params.clip = { ...clip, scale: scale || 1 }
    const r = await this.send('Page.captureScreenshot', params)
    writeFileSync(file, Buffer.from(r.data, 'base64'))
    return file
  }

  /**
   * Собирает все видимые элементы, по которым можно щёлкнуть мышью.
   * Нужно, чтобы «протыкать» интерфейс целиком, как это делал бы человек.
   * Для каждого помечаем, не перекрыт ли он чем-то сверху — так ловятся
   * всплывашки и накладки, которые съедают щелчки.
   */
  async interactive() {
    return this.eval(`(function(){
      var sel = 'button,[role="switch"],[role="button"],[role="tab"],a[href],input,select,textarea,.nav-item,.preset,.card-clickable';
      var out = [];
      document.querySelectorAll(sel).forEach(function(el, i){
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        var st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none' || parseFloat(st.opacity) < 0.05) return;
        if (st.pointerEvents === 'none') return;
        if (r.bottom < 4 || r.top > innerHeight - 4) return;
        var name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').replace(/\\s+/g, ' ').trim();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var top = document.elementFromPoint(cx, cy);
        var covered = top && top !== el && !el.contains(top);
        var by = '';
        if (covered) {
          by = top.tagName.toLowerCase() + '.' + String(top.className || '').split(' ')[0]
             + (top.textContent ? ' «' + top.textContent.replace(/\\s+/g, ' ').trim().slice(0, 30) + '»' : '');
        }
        out.push({
          i: i,
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute('role') || '',
          cls: String(el.className || '').slice(0, 60),
          text: name.slice(0, 70),
          covered: !!covered,
          coveredBy: by,
          x: Math.round(cx),
          y: Math.round(cy)
        });
      });
      return out;
    })()`)
  }

  /** Быстрые проверки, которые ловят типовые огрехи вёрстки. */
  async health() {
    return this.eval(`(function(){
      var de = document.documentElement;
      var named = 0, unnamed = [];
      document.querySelectorAll('button,a[href],input,select,textarea,[role="button"],[role="switch"]').forEach(function(el){
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        var st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none') return;
        var label = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || (el.textContent || '').trim();
        if (label) named++;
        else unnamed.push(el.tagName.toLowerCase() + '.' + String(el.className || '').split(' ')[0]);
      });
      var tiny = [];
      document.querySelectorAll('button,[role="button"]').forEach(function(el){
        var r = el.getBoundingClientRect();
        if (r.width < 2) return;
        if (r.height < 22) tiny.push((el.textContent || el.className || '').trim().slice(0, 30) + ' (' + Math.round(r.height) + 'px)');
      });
      var clipped = [];
      document.querySelectorAll('*').forEach(function(el){
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX === 'hidden' && el.clientWidth > 40) {
          var t = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
          if (t) clipped.push(el.tagName.toLowerCase() + '.' + String(el.className || '').split(' ')[0] + ' — «' + t + '»');
        }
      });
      return {
        title: document.title,
        theme: de.dataset.theme,
        hOverflow: de.scrollWidth > de.clientWidth + 1,
        overflowBy: de.scrollWidth - de.clientWidth,
        viewport: innerWidth + 'x' + innerHeight,
        named: named,
        unnamed: unnamed.slice(0, 12),
        tiny: tiny.slice(0, 12),
        clipped: clipped.slice(0, 12)
      };
    })()`)
  }

  /**
   * Ищет элементы, которые вылезают за свою карточку или за область содержимого.
   * Строка с длинной подписью может растянуть карточку вбок так, что текст и
   * стрелка уедут за край — сама страница при этом не «поедет», поэтому общий
   * признак горизонтальной прокрутки такое не ловит.
   */
  async findOverflow() {
    return this.eval(`(function(){
      var out = [];
      function limitFor(el){
        var card = el.closest('.card') || el.closest('.preset');
        var box = card || document.querySelector('.content');
        if (!box) return null;
        var r = box.getBoundingClientRect();
        return { right: r.right, what: card ? 'карточку' : 'область содержимого' };
      }
      document.querySelectorAll('.content *').forEach(function(el){
        if (el.closest('.toasts')) return;
        var s = getComputedStyle(el);
        if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') return;
        if (s.overflowX === 'auto' || s.overflowX === 'scroll' || s.overflowX === 'hidden') return;
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        var lim = limitFor(el);
        if (!lim) return;
        if (r.right > lim.right + 1) {
          out.push({
            tag: el.tagName.toLowerCase(),
            cls: String(el.className || '').split(' ')[0],
            text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 42),
            w: Math.round(r.width),
            kids: Array.from(el.children).map(function(c){
              return c.tagName.toLowerCase() + '.' + String(c.className || '').split(' ')[0] + ':' + Math.round(c.getBoundingClientRect().width);
            }).join(' '),
            right: Math.round(r.right),
            limit: Math.round(lim.right),
            by: Math.round(r.right - lim.right),
            what: lim.what
          });
        }
      });
      return out.slice(0, 12);
    })()`)
  }
}

/** Подключается к странице браузера, открытой на нужном адресе. */
export async function connect({ port, url, timeout = 20000 }) {
  const deadline = Date.now() + timeout
  let target = null
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const pages = list.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      target = pages.find((t) => url && t.url.startsWith(url)) || pages[0]
      if (target && target.url && target.url !== 'about:blank') break
    } catch {}
    await sleep(150)
  }
  if (!target) throw new Error('не нашёл страницу для подключения')

  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((ok, bad) => {
    ws.addEventListener('open', ok, { once: true })
    ws.addEventListener('error', () => bad(new Error('не удалось подключиться к отладочному порту')), { once: true })
  })

  const cdp = new Cdp(ws)
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  await cdp.send('Network.enable')

  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error' || p.type === 'warning' || p.type === 'assert') {
      const text = (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ')
      cdp.consoleErrors.push({ level: p.type, text })
    }
  })
  cdp.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {}
    cdp.pageErrors.push((d.exception && d.exception.description) || d.text || 'неизвестная ошибка')
  })
  cdp.on('Log.entryAdded', (p) => {
    const e = p.entry || {}
    if (e.level === 'error' && e.source !== 'deprecation') cdp.consoleErrors.push({ level: 'log', text: e.text })
  })
  cdp.on('Network.loadingFailed', (p) => {
    if (!p.canceled && p.type !== 'Image') cdp.failedRequests.push({ url: p.requestId, err: p.errorText })
  })

  return cdp
}

export { sleep }
