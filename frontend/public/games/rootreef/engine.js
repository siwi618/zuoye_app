'use strict'
/* Root Reef engine. A tale file (tale-*.js) defines TALE: its levels, the meaning of every piece,
   and the dictionary page that tamed monsters fill in. Nothing here knows about any one story.

   A level is a list of segments, played in order:
     { scene: [steps] }                                 a cutscene, tap to advance, skippable
     { goal, find: { itemId: { p, line } }, words, hint, win: [steps] }
                                                        a puzzle: tap things to find pieces, make the word
     { chase: { id, spots: [[x, y], ...], hits, ms }, goal, win: [steps] }
                                                        a chase: the monster darts between spots, faster
                                                        after each hit; tap it `hits` times. It cannot be lost.
   TALE.intro plays as a picture book before level 1; TALE.outro after the last level's reveal.
   Steps:
     { say: [who, text, 'below'?] }  speech bubble over (or under) an item       { think: [who, text] }  thought cloud
     { pic: [who, emoji] }  picture bubble (no words)         { narr: text }          narration, centre of the stage
     { do: ops, t }         change the scene, then wait t ms  { wait: ms }
     { stick: { by, on, text, side } }  a monster sticks its affix onto an item's label
     { shoot: { from, to, shot } }      { flee: { id, x } }   { tame: { id, drop } }
   Ops: { bg }, { fx: rain | dry | flash | fog | clear | whirl | still }, { add: item },
        { id, x, y, s, e, label, z, dur, hide, show, on: 'classes', off: 'classes' } */

const KEY = 'rootreef.v3'
const S = { started: false, lv: 0, done: [], found: {}, dict: [] }
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}) } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }

const $ = (s, r = document) => r.querySelector(s)
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

let R = null // the level being played
const EMBED = window.parent !== window // framed by Coral Study's /tools/rootreef

// ---------- Pauses: Skip, or leaving the level, cuts every one of them short ----------
const pending = new Set()
function hold(ms) { // ms == null: until the player taps
  if (!R || R.skip) return Promise.resolve()
  const r = R
  return new Promise((res) => {
    let t
    const done = () => { clearTimeout(t); pending.delete(done); if (r.tapWait === done) r.tapWait = null; res() }
    pending.add(done)
    if (ms == null) r.tapWait = done; else t = setTimeout(done, ms)
  })
}
const wait = (ms) => hold(ms)
const tap = () => hold(null)
const release = () => [...pending].forEach((f) => f())

document.addEventListener('click', (e) => {
  if (R && R.tapWait && !e.target.closest('.skip, .top, .lvls, .modal')) R.tapWait()
})
document.addEventListener('keydown', (e) => {
  if (!R || $('#dict').open) return
  if (R.tapWait && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); R.tapWait(); return }
  if (R.seg && !R.busy) {
    if (e.key === 'Enter' && !$('#go').disabled) make()
    if (e.key === 'Backspace' && R.picked.length) { R.picked.pop(); drawBar() }
  }
})

// ---------- Cover ----------
function cover() {
  release(); R = null; stopBook()
  drawLvls(); drawDictBtn()
  const g = $('#game'); g.innerHTML = ''
  const c = el('div', 'cover')
  c.innerHTML = `<div class="cover-hero">${HERO}</div><h2>${TALE.series}</h2><p>${TALE.author}《${TALE.title}》</p>`
  const row = el('div', 'row center')
  const go = el('button', 'btn', S.started ? `继续第 ${S.lv + 1} 关` : '翻开这本书 →')
  go.onclick = () => {
    S.started = true; save()
    if (S.introSeen) start(S.lv); else book(TALE.intro, () => start(S.lv))
  }
  row.append(go)
  if (S.introSeen) {
    const again = el('button', 'btn soft', '重看开头')
    again.onclick = () => book(TALE.intro, cover)
    row.append(again)
  }
  if (TALE.outro && S.done.length >= TALE.levels.length) {
    const end = el('button', 'btn soft', '重看结尾')
    end.onclick = () => book(TALE.outro, cover, OUTRO_HEAD)
    row.append(end)
  }
  if (S.started) {
    const reset = el('button', 'btn ghost', '清空进度，从头玩')
    reset.onclick = () => { if (confirm('清空所有进度（拼出的词、词典页）？')) { localStorage.removeItem(KEY); location.reload() } }
    row.append(reset)
  }
  c.append(row); g.append(c)
}

// ---------- The opening picture book ----------
// Pages turn by themselves after a few seconds, or sooner on a tap; Skip (or Esc) ends it at once.
// Seen once, it no longer plays by itself; the cover offers it again.
const PAGE_MS = 5000, TURN_MS = 1000
const INTRO_HEAD = { tale: '开头', h2: '翻开绘本' }, OUTRO_HEAD = { tale: '尾声', h2: '合上这本书' }
let B = null
function stopBook() {
  if (!B) return
  B.timers.forEach(clearTimeout); document.removeEventListener('keydown', B.key); B = null
}
function book(pages, done, head = INTRO_HEAD) {
  release(); R = null; stopBook()
  const b = B = { i: -1, busy: false, timers: [] }
  drawLvls()
  const g = $('#game')
  g.innerHTML = `
    <div class="head"><div class="tale">${head.tale} · ${TALE.author}《${TALE.title}》</div><h2>${head.h2}</h2><p>点画面翻到下一页，右上角可以跳过。</p></div>
    <div class="stage book" id="book"><button class="skip" id="skip">跳过 ⏭</button></div>`
  const st = $('#book')
  const end = () => { if (B !== b) return; stopBook(); if (pages === TALE.intro) { S.introSeen = true; save() } done() }
  const later = (ms, f) => b.timers.push(setTimeout(() => { if (B === b) f() }, ms))
  const turn = () => {
    if (B !== b || b.busy) return
    if (b.i >= pages.length - 1) return end()
    b.timers.forEach(clearTimeout); b.timers = []
    const i = ++b.i, p = pages[i]
    const old = st.querySelector('.pg:not(.turn)')
    const pg = drawPage(p, i, pages.length)
    const go = () => {
      pg.classList.remove('wait'); b.busy = false
      pg.querySelectorAll('.item').forEach((n) => (n._it.at || []).forEach(([ms, m]) => later(ms, () => moveItem(n, m))))
      later(p.ms || PAGE_MS, turn)
    }
    if (old) {
      b.busy = true
      // Turned from the spine in the middle, like a real book: the old page's right half lifts and
      // swings over to the left, and its back is the new page's left half.
      st.insertBefore(pg, old)
      const front = el('div', 'face front'), back = el('div', 'face back'), leaf = el('div', 'leaf')
      front.append(old.cloneNode(true)); back.append(drawPage(p, i, pages.length))
      leaf.append(front, back); old.classList.add('half'); old.after(leaf)
      setTimeout(() => { old.remove(); leaf.remove(); if (B === b) go() }, TURN_MS)
    } else { pg.classList.add('enter'); st.append(pg); go() }
  }
  $('#skip').onclick = (e) => { e.stopPropagation(); end() }
  st.onclick = turn
  b.key = (e) => {
    if ($('#dict').open) return
    if ([' ', 'Enter', 'ArrowRight'].includes(e.key)) { e.preventDefault(); turn() }
    if (e.key === 'Escape') end()
  }
  document.addEventListener('keydown', b.key)
  turn()
}
function drawPage(p, i, n) {
  const pg = el('div', 'pg wait' + (p.long ? ' long' : ''))
  pg.innerHTML = `<div class="art ib-${p.bg}"></div>
    <div class="cap"><span>${p.cap}</span><i class="dots">${Array.from({ length: n }, (_, k) => k === i ? '●' : '○').join('')}</i></div>`
  const art = pg.firstElementChild
  p.items.forEach((it) => {
    const d = el('div', 'item ' + (it.cls || ''), `<span class="e"${it.st ? ` style="${it.st}"` : ''}>${it.e}</span>`)
    d._it = it
    moveItem(d, it)
    d.style.zIndex = it.z ?? 2
    art.append(d)
  })
  return pg
}
function moveItem(d, m) {
  if (m.dur) d.style.transitionDuration = m.dur + 'ms'
  if (m.x !== undefined) d.style.left = m.x + '%'
  if (m.y !== undefined) d.style.bottom = m.y + '%'
  if (m.s !== undefined) d.style.fontSize = `calc(${m.s}cqw * var(--k))`
  if (m.o !== undefined) d.style.opacity = m.o
  if (m.r !== undefined) d.querySelector('.e').style.rotate = m.r + 'deg'
  if (m.on) m.on.split(' ').forEach((c) => { d.classList.remove(c); void d.offsetWidth; d.classList.add(c) })
  if (m.off) m.off.split(' ').forEach((c) => d.classList.remove(c))
}

function drawLvls() {
  const box = $('#lvls'); box.innerHTML = ''
  TALE.levels.forEach((L, i) => {
    const open = !L.soon && (i === 0 || S.done.includes(i - 1))
    const b = el('button', 'pill' + (R && R.i === i ? ' on' : ''), `${i + 1} · ${L.title}${L.soon ? ' · 制作中' : ''}`)
    b.disabled = !open
    b.onclick = () => start(i)
    box.append(b)
  })
}

// ---------- The dictionary page: one hole per monster, filled as each is tamed ----------
function drawDictBtn() {
  $('#dictBtn').innerHTML = `📖 词典页 <b>${S.dict.length}</b>/${TALE.dict.length}`
}
function openDict() {
  const d = $('#dict')
  d.querySelector('.holes').innerHTML = TALE.dict.map((h) => S.dict.includes(h.t)
    ? `<div class="hole got${h.boss ? ' boss' : ''}"><b>${h.show}</b><span>${h.zh}</span><i>${h.name}</i></div>`
    : `<div class="hole${h.boss ? ' boss' : ''}"><b>？</b><span>还没收服</span><i>${h.boss ? '最大的那只' : ''}</i></div>`).join('')
  d.showModal()
}

// ---------- A level ----------
async function start(i) {
  const L = TALE.levels[i]
  if (!L || L.soon) return
  release(); stopBook()
  S.lv = i; save()
  R = { L, i, items: L.items.map((it) => ({ ...it })), bag: (L.carry || []).map((t) => ({ t, carry: true })),
        taken: new Set(), find: {}, words: {}, picked: [], seg: null, skip: false, tapWait: null, busy: true }
  const r = R
  const g = $('#game'); g.innerHTML = ''
  g.innerHTML = `
    <div class="head"><div class="tale">第 ${i + 1} 关 · ${TALE.author}《${TALE.title}》</div><h2>${L.title}</h2><p id="goal"></p></div>
    <div class="stage" id="stage"><button class="skip" id="skip" hidden>跳过 ⏭</button></div>
    <div id="play" hidden>
      <div class="bar" id="bar"><div class="slots" id="slots"></div><button class="btn ghost" id="clr">清空</button><button class="btn" id="go">拼！</button></div>
      <div class="bagrow"><div class="baglabel"><span class="ic">🎒</span>背包</div><div class="bag" id="bag"></div></div>
      <div class="meta"><span id="found"></span><button class="btn soft" id="hintBtn">💡 提示</button></div>
    </div>
    <div id="cardBox"></div>
    <div id="end"></div>`
  $('#skip').onclick = () => { R.skip = true; release() }
  $('#clr').onclick = () => { R.picked = []; drawBar() }
  $('#go').onclick = make
  $('#hintBtn').onclick = hint
  setBg(L.bg, true)
  if (L.fog) fx('fog')
  drawLvls(); drawStage()
  for (const seg of L.segs) {
    if (R !== r) return
    if (seg.scene) await scene(seg.scene); else if (seg.chase) await chase(seg); else await puzzle(seg)
  }
  if (R === r) finish()
}

async function scene(steps) {
  const r = R
  $('#goal').textContent = '点画面任意处继续。'
  $('#stage .bub.quip')?.remove()
  R.skip = false; R.busy = true; $('#skip').hidden = false
  for (const s of steps) { if (R !== r) return; await step(s) }
  if (R !== r) return
  $('#skip').hidden = true; R.skip = false
}

async function step(s) {
  if (s.say) return bubble('say', ...s.say)
  if (s.think) return bubble('think', ...s.think)
  if (s.pic) return bubble('pic', ...s.pic)
  if (s.narr) return narrate(s.narr)
  if (s.do) { apply(s.do); return wait(s.t || 0) }
  if (s.wait) return wait(s.wait)
  if (s.stick) return stick(s.stick)
  if (s.shoot) return shoot(s.shoot)
  if (s.flee) return flee(s.flee)
  if (s.tame) return tame(s.tame)
}

// ---------- Stage ----------
const item = (id) => R.items.find((x) => x.id === id)
const node = (id) => $(`#stage [data-id="${id}"]`)

function drawStage() {
  const st = $('#stage')
  R.items.forEach((it) => {
    let n = node(it.id)
    if (!n) {
      n = el('button', 'item'); n.type = 'button'; n.dataset.id = it.id
      n.innerHTML = '<span class="e"></span>'
      n.onclick = () => search(it.id)
      st.append(n)
    }
    const f = (!!R.find[it.id] && !R.taken.has(it.id) || R.chase?.id === it.id) && !it.hidden
    n.className = ['item', it.cls, it.hidden && 'hide', f && 'find', f && R.nudge === it.id && 'nudge'].filter(Boolean).join(' ')
    n.tabIndex = f ? 0 : -1
    if (f) n.setAttribute('aria-label', '找找看'); else n.removeAttribute('aria-label')
    n.style.left = it.x + '%'; n.style.bottom = it.y + '%'; n.style.fontSize = `calc(${it.s}cqw * var(--k))`
    n.style.zIndex = it.z ?? 2
    n.style.transitionDuration = it.dur ? `${it.dur}ms` : ''
    const em = n.querySelector('.e')
    if (em._e !== it.e) { em._e = it.e; em.innerHTML = it.e }
    let lb = n.querySelector('.label')
    if (it.label) { if (!lb) { lb = el('span', 'label'); n.append(lb) } if (lb.innerHTML !== it.label) lb.innerHTML = it.label } else if (lb) lb.remove()
  })
}

function apply(ops) {
  for (const o of [].concat(ops)) {
    if (o.bg) setBg(o.bg)
    else if (o.fx) fx(o.fx)
    else if (o.add) { if (!item(o.add.id)) R.items.push({ ...o.add }) }
    else if (o.id) {
      const it = item(o.id); if (!it) continue
      for (const k of ['x', 'y', 's', 'e', 'label', 'z', 'dur']) if (o[k] !== undefined) it[k] = o[k]
      if (o.label !== undefined) it.base = undefined
      if (o.hide) it.hidden = true
      if (o.show) it.hidden = false
      const cls = new Set((it.cls || '').split(' ').filter(Boolean))
      if (o.on) o.on.split(' ').forEach((c) => cls.add(c))
      if (o.off) o.off.split(' ').forEach((c) => cls.delete(c))
      it.cls = [...cls].join(' ')
      if (cls.has('pop')) { const r = R; setTimeout(() => { if (R === r) { it.cls = it.cls.replace(/\bpop\b/, '').trim(); drawStage() } }, 700) }
    }
  }
  drawStage()
}

// Backgrounds cross-fade: the new layer fades in over the old one.
function setBg(name, instant) {
  const st = $('#stage'), old = [...st.querySelectorAll('.bgl')]
  const l = el('div', 'bgl bg-' + name)
  if (old.length) old[old.length - 1].after(l); else st.prepend(l)
  if (instant || R.skip) { old.forEach((o) => o.remove()); return }
  l.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1600, easing: 'ease-in-out' })
  setTimeout(() => old.forEach((o) => o.remove()), 1650)
}

function fx(name) {
  const st = $('#stage')
  if (name === 'rain' && !$('.rain', st)) st.append(el('div', 'rain'))
  if (name === 'dry') { const n = $('.rain', st); if (n) { n.classList.add('gone'); setTimeout(() => n.remove(), 1200) } }
  if (name === 'flash' && !R.skip) { const f = el('div', 'flash'); st.append(f); setTimeout(() => f.remove(), 700) }
  if (name === 'fog' && !$('.fogwall', st)) st.append(el('div', 'fogwall'))
  if (name === 'clear') $('.fogwall', st)?.classList.add('gone')
  if (name === 'whirl' && !$('.whirl', st)) st.append(el('div', 'whirl'))
  if (name === 'still') { const n = $('.whirl', st); if (n) { n.classList.add('gone'); setTimeout(() => n.remove(), 1200) } }
}

// Centre of an item, in px from the stage's top-left corner.
function centre(id) {
  const sr = $('#stage').getBoundingClientRect(), r = node(id).querySelector('.e').getBoundingClientRect()
  return { x: r.left - sr.left + r.width / 2, y: r.top - sr.top + r.height / 2 }
}

function hop(id) {
  const n = node(id)
  if (n) n.querySelector('.e').animate([{ translate: '0 0' }, { translate: '0 -8%' }, { translate: '0 0' }], { duration: 380 })
}

function toast(html, ms = 2600) {
  const st = $('#stage')
  st.querySelector('.toast')?.remove()
  const t = el('div', 'toast', html); st.append(t)
  setTimeout(() => t.remove(), ms)
}

// ---------- Bubbles ----------
async function bubble(kind, who, text, where) {
  if (R.skip) return
  const st = $('#stage')
  const b = el('div', `bub ${kind}${who === 'hero' ? ' hero' : ''}`, kind === 'pic' ? `<span class="pe">${text}</span>` : text)
  b.append(el('span', 'nx', '▸'))
  st.append(b); place(b, who, where); hop(who)
  await tap()
  b.remove()
}

// Over the speaker's head; under it when there is no room above, or when the line asks for 'below'.
function place(b, who, where) {
  const st = $('#stage'), sr = st.getBoundingClientRect()
  const n = node(who), e = n && !n.classList.contains('hide') && n.querySelector('.e')
  const bw = b.offsetWidth, bh = b.offsetHeight
  let cx = sr.width / 2, top = sr.height * 0.45, bot = top
  if (e) { const r = e.getBoundingClientRect(); cx = r.left - sr.left + r.width / 2; top = r.top - sr.top; bot = r.bottom - sr.top }
  const left = clamp(cx - bw / 2, 6, sr.width - bw - 6)
  let y = top - bh - 12, below = false
  if (y < 6 || where === 'below') { y = Math.min(bot + 12, sr.height - bh - 6); below = true }
  b.style.left = left + 'px'; b.style.top = y + 'px'
  b.style.setProperty('--tx', clamp(cx - left, 18, bw - 18) + 'px')
  b.classList.toggle('below', below)
}

// The companion's hints: a bubble that goes away on its own.
function quip(text, ms = 5000) {
  const st = $('#stage')
  st.querySelector('.bub.quip')?.remove()
  const b = el('div', 'bub say hero quip', text)
  st.append(b); place(b, 'hero'); hop('hero')
  setTimeout(() => b.remove(), ms)
}

async function narrate(text) {
  if (R.skip) return
  const v = el('div', 'narr', `<p>${text}</p>`)
  $('#stage').append(v)
  await wait(500)
  await tap()
  v.classList.add('out')
  setTimeout(() => v.remove(), 450)
}

// ---------- Monsters ----------
// A chip flies from the monster onto an item's label and becomes part of the word.
async function stick({ by, on, text, side = 'pre' }) {
  const it = item(on)
  if (it.base === undefined) it.base = it.label
  const label = side === 'pre' ? `<i>${text}</i>${it.base}` : `${it.base}<i>${text}</i>`
  if (!R.skip) {
    const st = $('#stage'), sr = st.getBoundingClientRect(), a = centre(by)
    const lr = node(on).querySelector('.label').getBoundingClientRect()
    const b = { x: lr.left - sr.left + (side === 'pre' ? 0 : lr.width), y: lr.top - sr.top + lr.height / 2 }
    const c = el('div', 'chipfly', text); st.append(c)
    c.animate([
      { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) scale(0.6)` },
      { transform: `translate(${(a.x + b.x) / 2}px, ${Math.min(a.y, b.y) - 40}px) translate(-50%, -50%) scale(1.3) rotate(-12deg)` },
      { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -50%) scale(1)` },
    ], { duration: 850, easing: 'ease-in-out', fill: 'forwards' })
    await wait(850)
    c.remove()
  }
  it.label = label; it.base = it.base ?? ''
  drawStage()
  const lb = node(on).querySelector('.label'); lb.classList.remove('stuck'); void lb.offsetWidth; lb.classList.add('stuck')
  await wait(600)
}

// Whatever the word made fires at a monster.
async function shoot({ from, to, shot, n = 6 }) {
  if (R.skip) return
  const st = $('#stage'), a = centre(from), b = centre(to)
  for (let k = 0; k < n; k++) {
    const s = el('div', 'fly', shot); st.append(s)
    s.animate([
      { transform: `translate(${a.x}px, ${a.y}px) scale(0.6)`, opacity: 1 },
      { transform: `translate(${(a.x + b.x) / 2}px, ${Math.min(a.y, b.y) - 40 - k * 10}px) scale(1.2) rotate(180deg)`, opacity: 1 },
      { transform: `translate(${b.x}px, ${b.y}px) scale(0.8) rotate(360deg)`, opacity: 0.2 },
    ], { duration: 650, delay: k * 120, easing: 'ease-in', fill: 'forwards' })
    setTimeout(() => s.remove(), 720 + k * 120)
  }
  await wait(560)
  await shake(to, 4)
}

async function shake(id, times = 3) {
  for (let k = 0; k < times; k++) {
    const n = node(id); if (!n || R.skip) return
    n.classList.remove('hit'); void n.offsetWidth; n.classList.add('hit')
    await wait(180)
  }
}

async function flee({ id, x = 118 }) {
  apply({ id, x, dur: 1600, on: 'fleeing' })
  await wait(1600)
  apply({ id, hide: true, dur: 0 })
}

// A tamed monster turns back into its dictionary scrap and flies home to the page.
async function tame({ id, drop }) {
  const has = TALE.dict.find((h) => h.t === drop)
  if (!R.skip) {
    await shake(id, 3)
    apply({ id, e: PAPER(has ? has.show : drop), on: 'pop', off: 'bob' })
    await wait(800)
    const from = node(id).querySelector('.e').getBoundingClientRect(), to = $('#dictBtn').getBoundingClientRect()
    const f = el('div', 'flypaper', PAPER(has ? has.show : drop))
    f.style.left = from.left + 'px'; f.style.top = from.top + 'px'; f.style.width = from.width + 'px'
    document.body.append(f)
    apply({ id, hide: true, dur: 0 })
    f.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(0.3)`, opacity: 0.6 },
    ], { duration: 900, easing: 'ease-in', fill: 'forwards' })
    await wait(900)
    f.remove()
  }
  apply({ id, hide: true, dur: 0 })
  if (!S.dict.includes(drop)) { S.dict.push(drop); save() }
  drawDictBtn()
  const btn = $('#dictBtn'); btn.classList.remove('glow'); void btn.offsetWidth; btn.classList.add('glow')
  if (!R.bag.some((p) => p.t === drop)) R.bag.push({ t: drop, carry: true })
  toast(`收服了！它变回了词典里的 <b>${drop}</b>，词典页补上了一个洞。`, 3200)
  await wait(1600)
}

// ---------- Puzzles ----------
async function puzzle(seg) {
  const r = R
  Object.assign(R, { seg, find: seg.find || {}, words: seg.words, picked: [], misses: 0, hints: 0, nudge: null, busy: false })
  $('#goal').textContent = seg.goal
  $('#cardBox').innerHTML = ''
  $('#play').hidden = false
  drawStage(); drawBag(); drawBar(); drawFound()
  await new Promise((res) => { R.solved = res; pending.add(res) })
  if (R !== r) return
  pending.delete(R.solved)
  R.busy = true; R.find = {}; drawStage(); drawBar()
  await wait(1200)
  if (R !== r) return
  $('#play').hidden = true
  R.seg = null
  if (seg.win) await scene(seg.win)
}

async function search(id) {
  if (R && R.chase && R.chase.id === id) return catchIt()
  if (!R || R.busy || !R.find[id] || R.taken.has(id)) return
  const { p, line } = R.find[id]
  R.taken.add(id); if (R.nudge === id) R.nudge = null
  drawStage()
  const st = $('#stage'), from = centre(id)
  const d = el('div', 'dropped', p); d.style.left = from.x + 'px'; d.style.top = from.y + 'px'; st.append(d)
  d.animate([{ transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0 }, { transform: 'translate(-50%,-130%) scale(1.15)', opacity: 1 }, { transform: 'translate(-50%,-120%) scale(1)' }], { duration: 500, easing: 'ease-out', fill: 'forwards' })
  toast(`${line}<b>${p}</b>`, 4200)
  setTimeout(() => {
    d.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 60%) scale(0.6)' }], { duration: 350, fill: 'forwards' })
    setTimeout(() => d.remove(), 400)
  }, 900)
  if (!R.bag.some((b) => b.t === p)) R.bag.push({ t: p, line })
  drawBag(); drawBar()
}

function drawBag() {
  const b = $('#bag'); b.innerHTML = ''
  if (!R.bag.length) b.append(el('span', 'none', '还是空的。点画面里的东西找找看。'))
  R.bag.forEach((p) => {
    const n = el('button', 'blk' + (p.carry ? ' carry' : ''), p.t)
    n.dataset.t = p.t
    n.title = p.carry ? '从怪物身上收服来的' : (p.line || '') + p.t
    n.onclick = () => pick(p.t)
    b.append(n)
  })
}

// in- turns into im- before m, p and b (impossible, immortal, import).
function compose(ps) {
  const parts = ps.map((t, k) => (t === 'in' && /^[mpb]/.test(ps[k + 1] || '') ? 'im' : t))
  return { parts, text: parts.join('') }
}

function drawBar() {
  const s = $('#slots'); s.innerHTML = ''
  if (!R.picked.length) s.append(el('span', 'empty', '从背包里点两三块，拼成一个词'))
  const { parts, text } = compose(R.picked)
  R.picked.forEach((t, i) => {
    if (i) s.append(el('span', 'plus', '+'))
    const morph = parts[i] !== t
    const c = el('button', 'chip' + (morph ? ' morph' : ''), parts[i])
    c.title = morph ? `${t} 碰到 ${R.picked[i + 1][0]}，变成了 ${parts[i]}` : '拿掉'
    c.onclick = () => { R.picked.splice(i, 1); drawBar() }
    s.append(c)
  })
  if (R.picked.length > 1) s.append(el('span', 'word', '= ' + text))
  document.querySelectorAll('#bag .blk').forEach((b) => b.classList.toggle('used', R.picked.includes(b.dataset.t)))
  $('#go').disabled = R.picked.length < 2 || R.busy
}

const allWords = (L) => Object.assign({}, ...L.segs.filter((s) => s.words).map((s) => s.words))

function drawFound() {
  const all = Object.keys(allWords(R.L)), got = all.filter((w) => S.found[w])
  $('#found').innerHTML = `这一关能拼出 <b>${all.length}</b> 个词，已拼出 <b>${got.length}</b> 个`
}

function pick(t) {
  if (R.busy) return
  const i = R.picked.indexOf(t)
  if (i >= 0) R.picked.splice(i, 1); else if (R.picked.length < 3) R.picked.push(t)
  drawBar()
}

function card(html, cls) { const b = $('#cardBox'); b.innerHTML = ''; b.append(el('div', 'card ' + (cls || ''), html)) }

function make() {
  if (!R || R.busy || R.picked.length < 2) return
  const word = compose(R.picked).text
  const w = R.words[word]
  if (!w) {
    const elsewhere = allWords(R.L)[word]
    if (!elsewhere) R.misses++
    const bar = $('#bar'); bar.classList.remove('shake'); void bar.offsetWidth; bar.classList.add('shake')
    const why = elsewhere
      ? (S.found[word] ? '这个词刚才已经拼过了。现在要拼的是另一个。' : '这个词这一关拼得出来，但不是现在。')
      : '拼出来了……但什么也没发生。换个组合试试？'
    card(`<div class="big">🤔</div><div><div class="w">${word}</div><div class="say">${why}</div></div>`, 'no')
    if (R.misses >= 2 && !R.hints) quip('卡住了？点下面的「提示」。', 3500)
    return
  }
  const fresh = !S.found[word]
  S.found[word] = true; save()
  card(`<div class="big">${w.e}</div><div><div class="w">${word}<span>${w.zh}</span>${fresh ? ' <span class="new">新词 +1</span>' : ''}</div><div class="say">${w.say}</div></div>`, w.solve ? 'win' : '')
  const m = el('div', 'made', w.e); $('#stage').append(m); setTimeout(() => m.remove(), 1600)
  R.picked = []; drawFound()
  if (w.fx) setTimeout(() => apply(w.fx), 500)
  if (w.solve) { R.busy = true; R.solved() }
  drawBar()
}

function hint() {
  if (!R || !R.seg || R.busy) return
  R.hints++
  const left = Object.keys(R.find).filter((id) => !R.taken.has(id) && !item(id)?.hidden)
  if (left.length) { R.nudge = left[0]; drawStage(); quip('还有东西没找过，看看在晃的那个。'); return }
  const sol = Object.entries(R.words).find(([, w]) => w.solve)
  quip(R.hints % 2
    ? (R.seg.hint || '想想找到每一块时的那句话，它在暗示这块的意思。')
    : `答案由 ${sol[1].p.length} 块组成，第一块是「${sol[1].p[0]}」。`)
}

// ---------- A chase: the monster darts about; tap it a few times to catch it ----------
async function chase(seg) {
  const r = R, c = seg.chase, n = c.hits || 3
  R.chase = { id: c.id, hits: 0, n, ms: c.ms || 1300, k: 0, t: 0 }
  R.busy = false
  $('#goal').textContent = seg.goal
  $('#cardBox').innerHTML = ''
  const dart = () => {
    const h = R === r && R.chase; if (!h) return
    h.k = (h.k + 1 + Math.floor(Math.random() * (c.spots.length - 1))) % c.spots.length
    const [x, y] = c.spots[h.k]
    apply({ id: c.id, x, y, dur: Math.round(h.ms * 0.4) })
    h.t = setTimeout(dart, h.ms)
  }
  drawStage()
  await new Promise((res) => { R.chase.done = res; pending.add(res); dart() })
  if (R !== r) return
  clearTimeout(R.chase.t); pending.delete(R.chase.done); R.chase = null
  R.busy = true; drawStage()
  await wait(500)
  if (seg.win) await scene(seg.win)
}
function catchIt() {
  const h = R.chase
  if (h.caught) return
  h.hits++
  shake(h.id, 2)
  if (h.hits >= h.n) { h.caught = true; clearTimeout(h.t); toast('抓住了！', 1600); h.done(); return }
  toast(`打中了！还差 <b>${h.n - h.hits}</b> 下`, 1400)
  h.ms = Math.max(650, Math.round(h.ms * 0.78))
}

// ---------- After a level: what the pieces were ----------
function finish() {
  const { L, i } = R
  R.busy = true
  if (!S.done.includes(i)) S.done.push(i)
  S.lv = Math.min(i + 1, TALE.levels.length - 1)
  if (TALE.levels[S.lv].soon) S.lv = i
  save(); drawLvls()
  $('#goal').textContent = '这一关结束了。'
  $('#skip').hidden = true
  const words = Object.entries(allWords(L)), rv = L.reveal
  const P = (t) => TALE.pieces[t]
  const box = el('div', 'reveal')
  box.innerHTML = `<h3>📖 揭晓：刚才那些零件是什么</h3>
    <p class="sub">英语里很多词是拼出来的。这些零件叫词根、前缀、后缀，认识它们，生词也能猜个大概。</p>
    <div class="pieces">${rv.pieces.map((t) => `<span class="piece"><b>${P(t)[0]}</b>${P(t)[1]}<i>${P(t)[2]}</i></span>`).join('')}</div>
    <ul class="wlist">${words.map(([k, w]) => S.found[k]
      ? `<li>${w.e} <b>${k}</b> ${w.zh} <span class="x">= ${w.p.map((t) => `${P(t)[0]}（${P(t)[1]}）`).join(' + ')}</span></li>`
      : `<li class="lock">❔ ${'_ '.repeat(k.length).trim()}　<span class="x">还没拼出来</span></li>`).join('')}</ul>
    <div class="fams"><h4>同一家族的词</h4>${rv.fams.map(([h, m, ws]) => `<p><b>${h}</b> <span class="m">${m}</span>　${ws}</p>`).join('')}</div>
    ${rv.tip ? `<p class="tip">${rv.tip}</p>` : ''}`
  const row = el('div', 'row')
  if (words.some(([k]) => !S.found[k])) { const a = el('button', 'btn soft', '再玩一次，把词找齐'); a.onclick = () => start(i); row.append(a) }
  const next = TALE.levels[i + 1], last = !next && TALE.outro
  const nx = el('button', 'btn', next && !next.soon ? '下一关 →' : last ? '合上这本书 →' : '后面的关卡还在做 · 回封面')
  nx.onclick = () => (next && !next.soon ? start(i + 1) : last ? book(TALE.outro, cover, OUTRO_HEAD) : cover())
  row.append(nx); box.append(row)
  $('#end').append(box)
  // In Coral Study's frame the page itself scrolls; the frame grows a moment later, so ask the page.
  if (EMBED) setTimeout(() => parent.postMessage({ rootreef: 'scroll', y: Math.round(box.getBoundingClientRect().top) }, location.origin), 150)
  else box.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ---------- Boot ----------
// Embedded in Coral Study (/tools/rootreef): tell the page how tall the game is, so the frame grows
// and shrinks with it and there is only ever one scrollbar.
if (EMBED) {
  document.documentElement.classList.add('embed')
  const wrap = $('.wrap')
  const tell = () => parent.postMessage({ rootreef: 'height', h: Math.ceil(wrap.getBoundingClientRect().height) }, location.origin)
  new ResizeObserver(tell).observe(wrap)
  tell()
}
$('#brand').onclick = cover
$('#dictBtn').onclick = openDict
$('#dictClose').onclick = () => $('#dict').close()
document.title = `${TALE.series} · 《${TALE.title}》`
cover()
