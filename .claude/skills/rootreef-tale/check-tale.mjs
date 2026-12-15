#!/usr/bin/env node
// Checks a Root Reef tale file (tale-*.js) against the design rules in SKILL.md.
//   node .claude/skills/rootreef-tale/check-tale.mjs [path/to/tale-xxx.js]
// Default: frontend/public/games/rootreef/tale-mermaid.js. art.js and shelf.js from the same folder are
// loaded first: tale files use art.js's pictures and put themselves in shelf.js's TALES. Exit code 1 when there is an error; warnings and the
// "check by hand" list never fail the run.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const file = path.resolve(process.argv[2] || 'frontend/public/games/rootreef/tale-mermaid.js')
const dir = path.dirname(file), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8')
// art.js (pictures) and shelf.js (TALES, the books) come first; the tale file puts itself in TALES.
const ctx = {}
vm.createContext(ctx)
vm.runInContext(`${read('art.js')}\n${read('shelf.js')}\n${fs.readFileSync(file, 'utf8')}\nthis.__T = TALES`, ctx, { filename: file })
const [id, T] = Object.entries(ctx.__T)[0] || []
if (!T) { console.error(`${file} 没有把自己放进 TALES（应该写成 TALES.<id> = { ... }）`); process.exit(1) }

const errors = [], warns = [], hand = []
const BOOKS_HAS = (id) => vm.runInContext(`BOOKS.some((b) => b.id === ${JSON.stringify(id)})`, ctx)
const E = (where, msg) => errors.push(`${where}：${msg}`)
const W = (where, msg) => warns.push(`${where}：${msg}`)
const has = (p) => Object.hasOwn(T.pieces, p)

// Names from adaptations that are not public domain. Add to this when a new tale has a famous film.
const BANNED = ['Ariel', '爱丽儿', '艾莉儿', 'Sebastian', '塞巴斯蒂安', 'Ursula', '乌苏拉', 'Flounder', '小比目鱼', 'Elsa', '艾莎', 'Olaf', '雪宝']
// Etymology said as fact: these words need a "一种说法 / 可能" nearby, or a person to check them.
const ETYMO = /来自|源自|源于|本来是|原本是|原意|词源|同源|其实是/
const HEDGE = /一种说法|可能|据说|有人认为|学界|说法不一|不确定|大概/
const SAY_MAX = 24 // a bubble holds two lines of about 20 characters
// Width in Chinese characters: Latin letters, digits and spaces are about half as wide.
const width = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.5 : 1), 0)
const NARR_MAX = 10 // narration is for the heaviest moments only, across the whole tale

const texts = [] // [where, text] for the banned-name and etymology scans
let narrs = 0
const obtained = new Set() // pieces found or tamed in earlier levels
const drops = [] // [level index, piece]

const opsOf = (d) => (Array.isArray(d) ? d : [d]).filter(Boolean)

T.levels.forEach((L, li) => {
  const lv = `第 ${li + 1} 关「${L.title}」`
  const ids = new Set((L.items || []).map((it) => it.id))
  // items added during the level count as existing from the start: the order is the author's business
  const walkAdds = (steps = []) => steps.forEach((s) => s.do && opsOf(s.do).forEach((o) => o.add && ids.add(o.add.id)))
  L.segs.forEach((g) => { walkAdds(g.scene); walkAdds(g.win) })
  const need = (where, id, what) => { if (id && !ids.has(id)) E(where, `${what}「${id}」不在这一关的物件里`) }

  const bag = new Set(L.carry || [])
  for (const p of L.carry || []) {
    if (!has(p)) E(lv, `carry 里的 ${p} 不在 pieces 里`)
    if (!obtained.has(p)) E(lv, `carry 带进来的 ${p} 在前面的关里没拿到过（零件要先拿后用）`)
  }
  const usedHere = new Set()

  const steps = (list = [], where) => list.forEach((s, k) => {
    const at = `${where} 第 ${k + 1} 步`
    for (const kind of ['say', 'think', 'pic']) if (s[kind]) {
      need(at, s[kind][0], '说话的')
      if (kind !== 'pic') {
        texts.push([at, s[kind][1]])
        if (width(s[kind][1]) > SAY_MAX) W(at, `气泡约 ${Math.round(width(s[kind][1]))} 字宽，超过 ${SAY_MAX}，拆成两个：「${s[kind][1]}」`)
      }
    }
    if (s.narr) { narrs++; texts.push([at, s.narr]) }
    if (s.do) opsOf(s.do).forEach((o) => { if (o.id) need(at, o.id, '要改的物件') })
    if (s.stick) {
      need(at, s.stick.by, '贴词缀的怪物'); need(at, s.stick.on, '被贴的物件')
      const on = (L.items || []).find((it) => it.id === s.stick.on)
      if (on && !on.label) W(at, `stick 贴到「${on.id}」上，但它没有 label，玩家看不出意思变了`)
    }
    if (s.shoot) { need(at, s.shoot.from, '射击的'); need(at, s.shoot.to, '被射的') }
    if (s.flee) need(at, s.flee.id, '逃跑的')
    if (s.tame) {
      need(at, s.tame.id, '被收服的')
      const p = s.tame.drop
      if (!T.dict.some((h) => h.t === p)) E(at, `收服掉落的 ${p} 不是词典页上的洞`)
      if (!has(p)) E(at, `掉落的 ${p} 不在 pieces 里`)
      bag.add(p); drops.push([li, p])
    }
  })

  L.segs.forEach((g, si) => {
    const where = `${lv} 第 ${si + 1} 段`
    if (g.scene) return steps(g.scene, where)
    if (g.chase) need(where, g.chase.id, '追逐的怪物')
    const found = new Set()
    for (const [id, f] of Object.entries(g.find || {})) {
      need(where, id, '能点的物件')
      if (!has(f.p)) E(where, `点「${id}」得到的 ${f.p} 不在 pieces 里`)
      if (!f.line) W(where, `点「${id}」没有 line（玩家不知道为什么得到 ${f.p}）`)
      else texts.push([where, f.line])
      found.add(f.p); bag.add(f.p)
    }
    if (g.words) {
      const sols = Object.entries(g.words).filter(([, w]) => w.solve)
      if (sols.length !== 1) E(where, `要有且只有一个 solve 的词，现在有 ${sols.length} 个`)
      const usedSeg = new Set()
      for (const [word, w] of Object.entries(g.words)) {
        for (const p of w.p) {
          if (!has(p)) E(where, `${word} 用到的 ${p} 不在 pieces 里`)
          else if (!bag.has(p)) E(where, `${word} 要用 ${p}，可是这时背包里还没有（零件要先拿后用）`)
          usedSeg.add(p); usedHere.add(p)
        }
        if (w.say) texts.push([`${where} ${word}`, w.say])
        if (w.say && width(w.say) > SAY_MAX * 2) W(`${where} ${word}`, `拼出后那句约 ${Math.round(width(w.say))} 字宽，偏长`)
      }
      for (const p of found) if (!usedSeg.has(p)) W(where, `找到的 ${p} 这一段没有词用上（白找）`)
      if (sols.length === 1 && !g.goal) W(where, '谜题没有 goal')
    }
    steps(g.win, `${where} 赢了以后`)
  })

  for (const p of L.carry || []) if (!usedHere.has(p)) W(lv, `carry 带进来的 ${p} 这一关没有词用上`)
  const sol = new Set(L.segs.flatMap((g) => Object.values(g.words || {}).filter((w) => w.solve).flatMap((w) => w.p)))
  const rp = new Set(L.reveal?.pieces || [])
  if (!L.reveal) E(lv, '没有揭晓页 reveal')
  else {
    for (const p of rp) if (!has(p)) E(`${lv} 揭晓页`, `${p} 不在 pieces 里`)
    for (const p of sol) if (!rp.has(p)) W(`${lv} 揭晓页`, `正解里的 ${p} 没在揭晓页出现`)
    texts.push([`${lv} 揭晓页小贴士`, L.reveal.tip || ''])
    for (const f of L.reveal.fams || []) texts.push([`${lv} 揭晓页 ${f[0]}`, f.join(' ')])
  }
  for (const g of L.segs) for (const f of Object.values(g.find || {})) obtained.add(f.p)
  for (const [i, p] of drops) if (i === li) obtained.add(p)
  for (const p of L.carry || []) obtained.add(p)
})

// Dictionary page: one hole per monster, each tamed exactly once, the boss last.
for (const h of T.dict) {
  const n = drops.filter(([, p]) => p === h.t).length
  if (n !== 1) E('词典页', `洞 ${h.show} 被收服了 ${n} 次（应该正好 1 次）`)
}
if (T.dict.length && !T.dict.at(-1).boss) W('词典页', '最后一个洞不是 boss')
// A drop should be worth having: used in a later level, unless it only fills the dictionary.
for (const [li, p] of drops) {
  const later = T.levels.slice(li + 1).some((L) => L.segs.some((g) => Object.values(g.words || {}).some((w) => w.p.includes(p))))
  const boss = T.dict.find((h) => h.t === p)?.boss
  if (!later && !boss) hand.push(`第 ${li + 1} 关掉落的 ${p} 后面没再用到，只进词典页。是有意的吗？（《海的女儿》的 mis- 是有意的）`)
}
if (narrs > NARR_MAX) W('全书', `旁白 ${narrs} 句，超过 ${NARR_MAX} 句`)
for (const pg of [...(T.intro || []), ...(T.outro || [])]) if (pg.cap) texts.push(['绘本', pg.cap])

for (const [where, t] of texts) {
  for (const b of BANNED) if (t.includes(b)) E(where, `出现了改编作品里的名字「${b}」（版权）`)
  for (const s of t.split(/(?<=[。！？])/)) if (ETYMO.test(s) && !HEDGE.test(s)) hand.push(`${where}：「${s.trim()}」——词源说成了定论，确认是公认的，否则改成「一种说法是」`)
}

if (!BOOKS_HAS(id)) warns.push(`书架：shelf.js 里没有 id 为 ${id} 的书，它不会出现在书架上`)
console.log(`《${T.title}》（${id}） ${T.levels.length} 关 · ${Object.keys(T.pieces).length} 个零件 · 词典页 ${T.dict.length} 个洞 · 旁白 ${narrs} 句`)
const list = (head, xs) => { if (xs.length) console.log(`\n${head}（${xs.length}）\n` + xs.map((x) => '  - ' + x).join('\n')) }
list('✗ 错误', errors)
list('! 提醒', warns)
list('? 要人看一眼', hand)
console.log(errors.length ? '\n有错误，先改。' : '\n没有错误。')
process.exit(errors.length ? 1 : 0)
