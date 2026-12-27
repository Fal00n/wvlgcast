// Сценарии проверки интерфейса: щёлкаем по экранам так, как это делал бы человек.
// Каждый сценарий получает оснастку и складывает замечания в общий отчёт.

import { dirname, join } from 'node:path'

/** Пропускаем в общем протыкивании то, что уводит со страницы. */
function skipForSweep(it) {
  const cls = it.cls || ''
  return cls.includes('nav-item') || cls.includes('theme-btn') || it.tag === 'select'
}

function keyOf(it) {
  return [it.tag, it.role, it.cls, it.text].join('|')
}

async function settle(cdp, ms = 160) {
  await new Promise((r) => setTimeout(r, ms))
}

/** Находит элемент по подписи и щёлкает по нему настоящей мышью. */
async function clickText(cdp, selector, text, { index = 0 } = {}) {
  const box = await cdp.eval(`(function(){
    var list = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).filter(function(el){
      var r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden';
    });
    var hits = list.filter(function(el){ return (el.getAttribute('aria-label') || el.textContent || '').includes(${JSON.stringify(text)}) });
    var el = hits[${index}];
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, count: hits.length };
  })()`)
  if (!box) throw new Error('нет элемента с подписью «' + text + '» среди ' + selector)
  await cdp.clickAt(box.x, box.y)
  return box
}

/** Ждём, пока страница прокрутится вверх и успокоится. */
async function topOfPage(cdp) {
  await cdp.eval(`(function(){document.querySelector('.content') && (document.querySelector('.content').scrollTop = 0); return true})()`)
}

/** Ловит элементы, которые вылезли за карточку или за область содержимого. */
async function overflowCheck(env, label) {
  const list = await env.cdp.findOverflow()
  for (const o of list.slice(0, 6)) {
    env.check(
      false,
      `${label}: «${o.text}» (${o.tag}.${o.cls}) вылезает за ${o.what} на ${o.by}px — правый край ${o.right}, граница ${o.limit}`
    )
    console.log(`   · ${o.tag}.${o.cls} w=${o.w} дети: ${o.kids}`)
  }
  return list.length
}

export const scenarios = {
  // Точка отладки: снимаем состояние наведения и фокуса, чтобы понимать,
  // откуда берутся подсветки на снимках.
  async probe(env) {
    const { cdp } = env
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2, button: 'none', buttons: 0 })
    await cdp.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`)
    await settle(cdp, 400)
    const info = await cdp.eval(`(function(){
      var rows = Array.from(document.querySelectorAll('.content .rows .row'));
      return {
        hovered: Array.from(document.querySelectorAll(':hover')).map(function(e){return e.tagName.toLowerCase()+'.'+String(e.className||'').split(' ')[0]}),
        active: document.activeElement ? document.activeElement.tagName.toLowerCase()+'.'+String(document.activeElement.className||'').split(' ')[0] : null,
        rows: rows.slice(0,4).map(function(r){
          var s = getComputedStyle(r);
          return { text: r.textContent.replace(/\\s+/g,' ').trim().slice(0,22), bg: s.backgroundColor, outline: s.outlineWidth+' '+s.outlineStyle+' '+s.outlineColor, hover: r.matches(':hover'), focusVisible: r.matches(':focus-visible') };
        })
      };
    })()`)
    console.log('   · ' + JSON.stringify(info))
    const shotPath = await env.shot('probe-home')
    // Крупный план карточки «Способ подключения» — видно мелкие огрехи вёрстки.
    const card = await cdp.eval(`(function(){
      var t = Array.from(document.querySelectorAll('.card-title')).find(function(e){return e.textContent.includes('Способ подключения')});
      if (!t) return null;
      var card = t.closest('.card');
      var r = card.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    })()`)
    if (card) {
      const file = join(dirname(shotPath), 'probe-card-zoom.png')
      await cdp.screenshot(file, { clip: card, scale: 3 })
      console.log('   · крупный план: ' + file)
    }
    // Что находится у левой кромки карточки: ищем, не перекрыл ли что-то границу.
    const edge = await cdp.eval(`(function(){
      var t = Array.from(document.querySelectorAll('.card-title')).find(function(e){return e.textContent.includes('Способ подключения')});
      if (!t) return [];
      var card = t.closest('.card');
      var cr = card.getBoundingClientRect();
      var out = [];
      for (var dy = 2; dy <= cr.height - 2; dy += 12) {
        var els = document.elementsFromPoint(cr.left + 0.5, cr.top + dy);
        out.push(Math.round(dy) + ' → ' + els.map(function(e){return e.tagName.toLowerCase()+'.'+String(e.className||'').split(' ')[0]}).join(' < '));
      }
      return out;
    })()`)
    for (const line of edge) console.log('   · ' + line)
    // Ширины строк «Способ подключения»: ищем, что вылезает за карточку.
    const rows = await cdp.eval(`(function(){
      var out = [];
      document.querySelectorAll('.content .rows .row').forEach(function(r){
        var st = getComputedStyle(r);
        var meta = r.querySelector('.rmeta');
        var cr = r.closest('.card').getBoundingClientRect();
        out.push({
          text: r.textContent.replace(/\\\\s+/g,' ').trim().slice(0,26),
          rowW: Math.round(r.getBoundingClientRect().width),
          rowRight: Math.round(r.getBoundingClientRect().right),
          cardRight: Math.round(cr.right),
          scrollW: r.scrollWidth,
          disp: st.display, ws: st.whiteSpace, ov: st.overflowX, minW: st.minWidth,
          metaW: meta ? Math.round(meta.getBoundingClientRect().width) : null,
          metaScrollW: meta ? meta.scrollWidth : null,
          metaWS: meta ? getComputedStyle(meta).whiteSpace : null,
          metaOV: meta ? getComputedStyle(meta).overflow : null,
          metaFlex: meta ? getComputedStyle(meta).flex : null
        });
      });
      return out;
    })()`)
    console.log('   · rows: ' + JSON.stringify(rows, null, 0))
    return 'состояние наведения и фокуса снято'
  },

  // Загрузка: интерфейс должен собраться без ошибок и занять всё окно.
  async boot(env) {
    const { cdp } = env
    await cdp.waitFor('.app', { timeout: 15000 })
    await cdp.eval('document.fonts ? document.fonts.ready.then(() => true) : true')
    await settle(cdp, 400)

    const h = await cdp.health()
    env.check(!h.hOverflow, `горизонтальная прокрутка при ${h.viewport}: лишних ${h.overflowBy}px`)
    env.check(h.unnamed.length === 0, 'кнопки без подписи: ' + h.unnamed.join(', '))
    env.check(await cdp.exists('.side'), 'нет боковой панели')
    env.check(await cdp.exists('.nav-item'), 'нет пунктов меню')

    const nav = await cdp.eval(`document.querySelectorAll('.nav-item').length`)
    env.check(nav === 7, `пунктов меню ${nav}, ожидалось 7`)

    await env.shot('boot-dark')
    await cdp.eval(`localStorage.setItem('wvlgcast-theme','light'); document.documentElement.dataset.theme='light'`)
    await settle(cdp, 250)
    await env.shot('boot-light')
    await cdp.eval(`localStorage.setItem('wvlgcast-theme','dark'); document.documentElement.dataset.theme='dark'`)
    await settle(cdp, 200)
    return 'загрузилось, панель и меню на месте'
  },

  // Каждый пункт меню открывается и что-то показывает.
  async views(env) {
    const { cdp } = env
    const n = await cdp.eval(`document.querySelectorAll('.nav-item').length`)
    const names = []
    for (let i = 0; i < n; i++) {
      const label = await cdp.eval(`document.querySelectorAll('.nav-item')[${i}].textContent.replace(/\\s+/g,' ').trim()`)
      await cdp.click('.nav-item', { index: i })
      await settle(cdp, 320)
      await topOfPage(cdp)

      const h1 = await cdp.eval(`(function(){var e=document.querySelector('.content h1');return e?e.textContent.trim():''})()`)
      env.check(!!h1, `экран «${label}» без заголовка`)
      env.check(await cdp.eval(`!!document.querySelector('.nav-item.active')`), `экран «${label}»: ни один пункт меню не подсвечен`)
      const activeLabel = await cdp.eval(`document.querySelector('.nav-item.active').textContent.replace(/\\s+/g,' ').trim()`)
      env.check(activeLabel === label, `подсвечен пункт «${activeLabel}», а нажат был «${label}»`)

      const h = await cdp.health()
      env.check(!h.hOverflow, `экран «${label}»: горизонтальная прокрутка (${h.overflowBy}px при ${h.viewport})`)
      await overflowCheck(env, `экран «${label}»`)
      await env.shot('view-' + String(i + 1).padStart(2, '0') + '-' + (h1 || label))

      // Вертикальная прокрутка: доходим до низа и обратно.
      const scroll = await cdp.eval(`(function(){
        var c = document.querySelector('.content');
        if (!c) return { canScroll: false };
        var before = c.scrollTop;
        c.scrollTop = c.scrollHeight;
        var atBottom = c.scrollTop + c.clientHeight >= c.scrollHeight - 2;
        var max = c.scrollHeight - c.clientHeight;
        c.scrollTop = before;
        return { canScroll: max > 4, atBottom: atBottom, max: max };
      })()`)
      if (scroll.canScroll) env.check(scroll.atBottom, `экран «${label}»: не доскроллить до конца`)
      names.push(h1 || label)
    }
    return 'экраны открылись: ' + names.join(', ')
  },

  // Протыкиваем всё, по чему можно щёлкнуть, на каждом экране.
  async sweep(env) {
    const { cdp } = env
    const n = await cdp.eval(`document.querySelectorAll('.nav-item').length`)
    let total = 0
    for (let v = 0; v < n; v++) {
      const label = await cdp.eval(`document.querySelectorAll('.nav-item')[${v}].textContent.replace(/\\s+/g,' ').trim()`)
      await cdp.click('.nav-item', { index: v })
      await settle(cdp, 300)
      await topOfPage(cdp)

      const seen = new Set()
      let coveredReported = 0
      for (let round = 0; round < 45; round++) {
        const items = await cdp.interactive()
        const next = items.find((it) => !skipForSweep(it) && !seen.has(keyOf(it)))
        if (!next) break
        seen.add(keyOf(next))
        if (next.covered && coveredReported < 6) {
          coveredReported++
          env.check(false, `«${label}»: «${next.text}» перекрыт элементом ${next.coveredBy} — щелчок по нему не пройдёт`)
        }
        const before = cdp.consoleErrors.length + cdp.pageErrors.length
        try {
          await cdp.clickAt(next.x, next.y)
          total++
        } catch (e) {
          env.check(false, `«${label}»: не смог щёлкнуть «${next.text}» — ${e.message}`)
        }
        await settle(cdp, 200)
        const after = cdp.consoleErrors.length + cdp.pageErrors.length
        if (after > before) {
          const fresh = cdp.consoleErrors.slice(-1)[0] || { text: cdp.pageErrors.slice(-1)[0] }
          env.check(false, `«${label}»: щелчок по «${next.text}» дал ошибку — ${fresh.text}`)
        }
        const h = await cdp.health()
        if (h.hOverflow) env.check(false, `«${label}»: после щелчка по «${next.text}» появилась горизонтальная прокрутка`)
        if (next.text && cdp.toastSeen === undefined) cdp.toastSeen = true
      }
      await topOfPage(cdp)
      await overflowCheck(env, `«${label}» после щелчков`)
      await env.shot('sweep-' + label)
    }
    return `щёлкнул ${total} раз по разным элементам`
  },

  // Сопряжение по Wi-Fi: поля, кнопка, тосты, список найденных устройств.
  async wifi(env) {
    const { cdp } = env
    const wifiIdx = await cdp.eval(`Array.from(document.querySelectorAll('.nav-item')).findIndex(function(e){return e.textContent.includes('Wi-Fi')})`)
    await cdp.click('.nav-item', { index: wifiIdx })
    await settle(cdp, 350)

    const inputs = await cdp.eval(`document.querySelectorAll('.content input.input').length`)
    env.check(inputs >= 2, `на экране Wi-Fi полей ввода ${inputs}, ожидалось не меньше двух`)

    // Кнопка «Сопрячь» должна быть неактивна, пока поля пустые.
    const disabledEmpty = await cdp.eval(`(function(){
      var b = Array.from(document.querySelectorAll('.content button')).find(function(x){return x.textContent.includes('Сопрячь')});
      return b ? (b.disabled || b.getAttribute('aria-disabled') === 'true') : null;
    })()`)
    env.check(disabledEmpty === true, '«Сопрячь» активна при пустых полях')

    await cdp.fill('.content input.input', '192.168.1.50:37001', { index: 0 })
    await cdp.fill('.content input.input', '123456', { index: 1 })
    await settle(cdp, 200)
    const val = await cdp.eval(`document.querySelectorAll('.content input.input')[0].value`)
    env.check(val === '192.168.1.50:37001', 'адрес не набрался в поле: ' + val)

    const enabled = await cdp.eval(`(function(){
      var b = Array.from(document.querySelectorAll('.content button')).find(function(x){return x.textContent.includes('Сопрячь')});
      return b ? !(b.disabled || b.getAttribute('aria-disabled') === 'true') : null;
    })()`)
    env.check(enabled === true, '«Сопрячь» осталась неактивной, когда оба поля заполнены')

    await clickText(cdp, 'button', 'Сопрячь')
    await settle(cdp, 700)
    const toast = await cdp.eval(`(function(){var t=document.querySelector('.toast');return t?t.textContent.trim():''})()`)
    env.check(!!toast, 'после сопряжения не появилось уведомление')
    await env.shot('wifi-после-сопряжения')

    // Найти и подключить
    const found = await cdp.eval(`!!Array.from(document.querySelectorAll('button')).find(function(b){return b.textContent.includes('Найти и подключить')})`)
    if (found) {
      await clickText(cdp, 'button', 'Найти и подключить')
      await settle(cdp, 800)
      const emptyOrRows = await cdp.eval(`document.querySelectorAll('.content .rows .row, .content .empty').length`)
      env.check(emptyOrRows > 0, 'после «Найти и подключить» список пуст и без пояснения')
      await env.shot('wifi-поиск')
    }
    return 'форма сопряжения и поиск работают'
  },

  // Настройки: пресеты, ручной режим, тумблеры, ползунки, выбор оформления.
  async settings(env) {
    const { cdp } = env
    const idx = await cdp.eval(`Array.from(document.querySelectorAll('.nav-item')).findIndex(function(e){return e.textContent.includes('Настройки')})`)
    await cdp.click('.nav-item', { index: idx })
    await settle(cdp, 400)

    // Пресеты: каждый должен применяться и подсвечиваться.
    const presets = await cdp.eval(`document.querySelectorAll('.content .preset').length`)
    env.check(presets >= 2, `пресетов на экране ${presets}`)
    for (let p = 0; p < presets; p++) {
      await cdp.click('.content .preset', { index: p })
      await settle(cdp, 320)
      const on = await cdp.eval(`document.querySelectorAll('.content .preset')[${p}].classList.contains('on')`)
      env.check(on, `пресет №${p + 1} не подсветился после нажатия`)
    }
    await env.shot('settings-пресеты')

    // Ручной режим.
    await cdp.eval(`(function(){var b=Array.from(document.querySelectorAll('.content .seg button')).find(function(x){return x.textContent.trim()==='Вручную'}); b.click(); return true})()`)
    await settle(cdp, 350)
    const manualOn = await cdp.eval(`(function(){
      var b=Array.from(document.querySelectorAll('.content .seg button')).find(function(x){return x.textContent.trim()==='Вручную'});
      return b.getAttribute('aria-pressed') === 'true';
    })()`)
    env.check(manualOn, 'режим «Вручную» не включился')

    // Тумблеры: каждый должен переключаться.
    const switches = await cdp.eval(`document.querySelectorAll('.content .sw').length`)
    env.check(switches >= 4, `тумблеров ${switches}, ожидалось не меньше четырёх`)
    for (let s = 0; s < switches; s++) {
      const before = await cdp.eval(`document.querySelectorAll('.content .sw')[${s}].getAttribute('aria-checked')`)
      const cover = await cdp.eval(`(function(){
        var el = document.querySelectorAll('.content .sw')[${s}];
        var r = el.getBoundingClientRect();
        var top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!top || top === el || el.contains(top)) return '';
        return top.tagName.toLowerCase() + ' «' + (top.textContent || '').replace(/\\s+/g,' ').trim().slice(0,30) + '»';
      })()`)
      await cdp.click('.content .sw', { index: s })
      await settle(cdp, 220)
      const after = await cdp.eval(`document.querySelectorAll('.content .sw')[${s}].getAttribute('aria-checked')`)
      env.check(before !== after, `тумблер №${s + 1} не переключился${cover ? ' — его перекрывает ' + cover : ''}`)
    }

    // Ползунок битрейта: тащим мышью.
    const range = await cdp.eval(`(function(){var r=document.querySelector('.content input[type=range]');if(!r)return null;var b=r.getBoundingClientRect();return {x:b.left,y:b.top,w:b.width,h:b.height}})()`)
    if (range) {
      await cdp.clickAt(range.x + range.w * 0.2, range.y + range.h / 2)
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: range.x + range.w * 0.2, y: range.y + range.h / 2, button: 'left', buttons: 1, clickCount: 1 })
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: range.x + range.w * 0.8, y: range.y + range.h / 2, button: 'left', buttons: 1 })
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: range.x + range.w * 0.8, y: range.y + range.h / 2, button: 'left', buttons: 0, clickCount: 1 })
      await settle(cdp, 300)
      const label = await cdp.eval(`(function(){var l=document.querySelector('.content .flabel');var e=Array.from(document.querySelectorAll('.content .flabel')).find(function(x){return x.textContent.includes('БИТРЕЙТ')});return e?e.textContent.trim():''})()`)
      env.check(/[0-9]/.test(label), 'подпись битрейта без числа: ' + label)
    }

    // Выпадающий список разрешения меняется стрелками клавиатуры.
    const selBefore = await cdp.eval(`(function(){var s=document.querySelector('.content select.input');return s?s.value:null})()`)
    if (selBefore !== null) {
      await cdp.eval(`document.querySelector('.content select.input').focus()`)
      await cdp.press('ArrowDown')
      await settle(cdp, 250)
      const selAfter = await cdp.eval(`document.querySelector('.content select.input').value`)
      env.check(selBefore !== selAfter, `список разрешения не меняется стрелками (${selBefore} → ${selAfter})`)
    }

    // Выбор оформления прямо в настройках.
    await cdp.eval(`(function(){var b=Array.from(document.querySelectorAll('.content .seg button')).find(function(x){return x.textContent.trim()==='Светлая'}); b.click(); return true})()`)
    await settle(cdp, 300)
    const light = await cdp.eval(`document.documentElement.dataset.theme`)
    env.check(light === 'light', 'светлая тема не включилась из настроек, получилось: ' + light)
    await env.shot('settings-ручной-светлая')
    await cdp.eval(`(function(){var b=Array.from(document.querySelectorAll('.content .seg button')).find(function(x){return x.textContent.trim()==='Тёмная'}); b.click(); return true})()`)
    await settle(cdp, 250)
    return 'пресеты, ручной режим, тумблеры и оформление отзываются'
  },

  // Переключение оформления кнопкой в подвале панели.
  async theme(env) {
    const { cdp } = env
    const seen = []
    for (let i = 0; i < 4; i++) {
      await cdp.click('.theme-btn')
      await settle(cdp, 260)
      const t = await cdp.eval(`document.documentElement.dataset.theme`)
      const mode = await cdp.eval(`localStorage.getItem('wvlgcast-theme')`)
      env.check(t === 'light' || t === 'dark', 'тема не определилась: ' + t)
      seen.push(mode + '→' + t)
      if (i === 0) await env.shot('theme-1-' + t)
      if (i === 1) await env.shot('theme-2-' + t)
    }
    const modes = await cdp.eval(`localStorage.getItem('wvlgcast-theme')`)
    env.check(['system', 'light', 'dark'].includes(modes), 'режим темы вне допустимого: ' + modes)
    return 'оформление по кругу: ' + seen.join(', ')
  },

  // Узкое окно: проверяем на самом маленьком размере, который разрешён
  // приложению (MinWidth 900), — там длинные подписи жмут сильнее всего.
  async narrow(env) {
    const { cdp } = env
    await cdp.resize(900, 600)
    await settle(cdp, 300)
    const n = await cdp.eval(`document.querySelectorAll('.nav-item').length`)
    let bad = 0
    for (let i = 0; i < n; i++) {
      const label = await cdp.eval(`document.querySelectorAll('.nav-item')[${i}].textContent.replace(/\\s+/g,' ').trim()`)
      await cdp.click('.nav-item', { index: i })
      await settle(cdp, 300)
      await topOfPage(cdp)
      const h = await cdp.health()
      env.check(!h.hOverflow, `узкое окно, экран «${label}»: горизонтальная прокрутка (${h.overflowBy}px)`)
      bad += await overflowCheck(env, `узкое окно, экран «${label}»`)
    }
    await cdp.resize(900, 820)
    await settle(cdp, 250)
    for (let i = 0; i < n; i++) {
      const label = await cdp.eval(`document.querySelectorAll('.nav-item')[${i}].textContent.replace(/\\s+/g,' ').trim()`)
      await cdp.click('.nav-item', { index: i })
      await settle(cdp, 300)
      await topOfPage(cdp)
      bad += await overflowCheck(env, `узкое высокое окно, экран «${label}»`)
    }
    await cdp.resetResize()
    return bad === 0 ? 'в узком окне ничего не вылезает' : `в узком окне вылезает за края: ${bad}`
  },

  // Разные размеры окна: ничего не должно уезжать по горизонтали.
  async sizes(env) {
    const { cdp } = env
    // Проверяем на главном экране — там самая плотная вёрстка строк.
    await cdp.click('.nav-item', { index: 0 })
    await settle(cdp, 350)
    // Не меньше 900 в ширину: это минимальный размер, который разрешает само окно.
    const sizes = [[1100, 740], [1000, 700], [940, 660], [900, 600], [1440, 900], [1100, 740]]
    for (const [w, h] of sizes) {
      await cdp.resize(w, h)
      await settle(cdp, 260)
      const health = await cdp.health()
      env.check(!health.hOverflow, `при ${w}×${h} горизонтальная прокрутка: лишних ${health.overflowBy}px`)
      await overflowCheck(env, `при ${w}×${h}`)
      await env.shot(`size-${w}x${h}`)
    }
    await cdp.resetResize()
    return 'размеры ' + sizes.map((s) => s.join('×')).join(', ')
  },

  // Журнал: копирование и очистка.
  async logs(env) {
    const { cdp } = env
    const idx = await cdp.eval(`Array.from(document.querySelectorAll('.nav-item')).findIndex(function(e){return e.textContent.includes('Журнал')})`)
    await cdp.click('.nav-item', { index: idx })
    await settle(cdp, 350)

    const lines = await cdp.eval(`document.querySelectorAll('.content .log-line').length`)
    if (lines > 0) {
      await cdp.eval(`(function(){var b=Array.from(document.querySelectorAll('.content .phead button')).find(function(x){return x.textContent.includes('Копировать')}); b.click(); return true})()`)
      await settle(cdp, 400)
      const t = await cdp.eval(`(function(){var t=document.querySelector('.toast');return t?t.textContent.trim():''})()`)
      env.check(!!t, 'после «Копировать» нет уведомления')

      await cdp.eval(`(function(){var b=Array.from(document.querySelectorAll('.content .phead button')).find(function(x){return x.textContent.includes('Очистить')}); b.click(); return true})()`)
      await settle(cdp, 450)
      const after = await cdp.eval(`document.querySelectorAll('.content .log-line').length`)
      env.check(after === 0, `после «Очистить» осталось ${after} строк`)
      const empty = await cdp.eval(`!!document.querySelector('.content .empty')`)
      env.check(empty, 'после очистки не показали пояснение вместо списка')
    }
    await env.shot('logs')
    return `строк в журнале было ${lines}`
  },
}

export const allOrder = ['boot', 'views', 'wifi', 'settings', 'theme', 'logs', 'sweep', 'sizes', 'narrow']
