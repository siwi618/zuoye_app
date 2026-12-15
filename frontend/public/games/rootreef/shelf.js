'use strict'
/* The bookcase on Root Reef's home page: which books stand on it, and how they look.
   Three shelves, one per difficulty: 1 入门 at the bottom (common prefixes and suffixes), 2 进阶 in the
   middle (Latin roots that change shape), 3 挑战 at the top (academic roots).

   A book: { id, lv, t (title), by (original author), c (colour), e (emblem, a key of EMBLEM), w, h (spine
   width and height, px), p (one line about it), r (roots it teaches, as shown on its card) }.
   A book is playable when a tale file has put itself in TALES under the same id (tale-mermaid.js:
   TALES.mermaid = { ... }); every other book shows as 制作中, and its roots are only a guess.
   Books stand on their shelf in the order listed here. */

const TALES = {}

const LEVELS = { 3: ['挑战', '★★★', 'lv3'], 2: ['进阶', '★★', 'lv2'], 1: ['入门', '★', 'lv1'] }

const EMBLEM = { // book emblems, 40×40, drawn in cream
  mermaid: '<path d="M8 24 q6 -5 12 0 t12 0" stroke="#fff3cf" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M20 6 C26 10 26 18 21 22 L27 30 C23 31 20 29 19 26 C18 29 15 31 11 30 L17 22 C13 18 14 10 20 6 Z" fill="#fff3cf"/>',
  duck: '<path d="M10 26 C10 18 18 16 22 20 C22 12 32 12 31 19 L35 20 L31 22 C31 30 24 33 18 33 C13 33 10 30 10 26 Z" fill="#fff3cf"/><circle cx="27" cy="17" r="1.4" fill="#5a4a2a"/>',
  pea: '<g fill="#fff3cf"><rect x="8" y="26" width="24" height="4" rx="2"/><rect x="9" y="21" width="22" height="4" rx="2"/><rect x="8" y="16" width="24" height="4" rx="2"/></g><circle cx="20" cy="33" r="3" fill="#bfe39a"/><path d="M14 10 l3 4 3 -5 3 5 3 -4 v4 h-12 z" fill="#ffd36b"/>',
  hood: '<path d="M20 6 C29 8 32 20 32 34 H8 C8 20 11 8 20 6 Z" fill="#fff3cf"/><circle cx="20" cy="20" r="6" fill="#f1cfb4"/><path d="M14 18 C15 12 25 12 26 18" fill="none" stroke="#5a4a2a" stroke-width="1.2"/>',
  crown: '<path d="M7 28 L9 13 L15 20 L20 9 L25 20 L31 13 L33 28 Z" fill="#fff3cf"/><rect x="7" y="29" width="26" height="4" rx="1.5" fill="#fff3cf"/><g fill="#e07a5f"><circle cx="20" cy="22" r="2"/><circle cx="13" cy="24" r="1.4"/><circle cx="27" cy="24" r="1.4"/></g>',
  bean: '<path d="M20 36 C14 28 26 24 20 16 C16 10 22 6 24 4" stroke="#fff3cf" stroke-width="2.6" fill="none" stroke-linecap="round"/><g fill="#bfe39a"><path d="M20 26 C14 26 11 22 11 19 C16 19 19 22 20 26 Z"/><path d="M21 17 C27 17 30 13 30 10 C25 10 22 13 21 17 Z"/></g><path d="M4 8 q4 -4 8 0 q4 -3 6 1" stroke="#fff3cf" stroke-width="1.6" fill="none"/>',
  match: '<rect x="18.5" y="16" width="3" height="20" rx="1" fill="#fff3cf"/><circle cx="20" cy="15" r="3.2" fill="#e07a5f"/><path d="M20 4 C25 9 24 13 20 14 C16 13 15 9 20 4 Z" fill="#ffd36b"/><g fill="#fff3cf" opacity="0.7"><circle cx="9" cy="10" r="1"/><circle cx="31" cy="8" r="1"/><circle cx="32" cy="22" r="0.8"/></g>',
  swan: '<path d="M26 8 C20 8 20 16 24 20 C27 24 24 28 16 28 C10 28 7 25 6 22 C12 24 16 22 18 20 C14 14 18 4 27 6 L33 7 L27 9 Z" fill="#fff3cf"/><path d="M5 32 q5 -3 10 0 t10 0 t10 0" stroke="#fff3cf" stroke-width="1.8" fill="none"/>',
  pipe: '<rect x="6" y="22" width="26" height="4" rx="2" transform="rotate(-25 19 24)" fill="#fff3cf"/><g fill="#5a4a2a"><circle cx="15" cy="25" r="0.9"/><circle cx="19" cy="23.2" r="0.9"/><circle cx="23" cy="21.4" r="0.9"/></g><g fill="#fff3cf"><circle cx="30" cy="10" r="2"/><rect x="31.4" y="3" width="1.2" height="7"/><circle cx="23" cy="8" r="1.6"/><rect x="24.2" y="2.5" width="1" height="5.5"/></g>',
}

const SHELF_DECO = { // what stands beside the books on each shelf: a stack of lying books, and one thing
  3: '<svg class="deco" width="54" height="42" viewBox="0 0 54 42"><rect x="2" y="30" width="50" height="11" rx="2" fill="#5a4a6a"/><rect x="6" y="19" width="44" height="11" rx="2" fill="#7a5a3a"/><rect x="3" y="9" width="46" height="10" rx="2" fill="#3f5a5a"/><g stroke="#ffe39a" stroke-width="1" opacity="0.7"><path d="M8 30v11M46 30v11M11 19v11M44 19v11M8 9v10M43 9v10"/></g></svg><svg class="deco far" width="44" height="60" viewBox="0 0 44 60"><path d="M22 60 V30 M22 40 C12 36 8 26 10 16 M22 34 C32 30 36 20 34 10 M10 16 C6 12 8 6 12 6 M34 10 C38 6 36 2 32 2" stroke="#ff8f7a" stroke-width="5" fill="none" stroke-linecap="round"/></svg>',
  2: '<svg class="deco" width="54" height="42" viewBox="0 0 54 42"><rect x="2" y="30" width="50" height="11" rx="2" fill="#7a3b3b"/><rect x="6" y="19" width="44" height="11" rx="2" fill="#3f5f7a"/><rect x="3" y="9" width="46" height="10" rx="2" fill="#6a7a3a"/><g stroke="#ffe39a" stroke-width="1" opacity="0.7"><path d="M8 30v11M46 30v11M11 19v11M44 19v11M8 9v10M43 9v10"/></g></svg><svg class="deco far" width="40" height="44" viewBox="0 0 40 44"><path d="M8 44 V18 C8 10 14 6 20 6 C26 6 32 10 32 18 V44 Z" fill="#a8d8e0" opacity="0.55"/><rect x="15" y="0" width="10" height="7" rx="2" fill="#c9a46a"/><path d="M14 30 q3 -6 6 0 t6 0" stroke="#fff" stroke-width="1.6" fill="none"/></svg>',
  1: '<svg class="deco far" width="54" height="42" viewBox="0 0 54 42"><rect x="2" y="30" width="50" height="11" rx="2" fill="#3f5a7a"/><rect x="6" y="19" width="44" height="11" rx="2" fill="#8a6a3a"/><rect x="3" y="9" width="46" height="10" rx="2" fill="#5a3a5a"/><g stroke="#ffe39a" stroke-width="1" opacity="0.7"><path d="M8 30v11M46 30v11M11 19v11M44 19v11M8 9v10M43 9v10"/></g></svg><svg class="deco" width="46" height="40" viewBox="0 0 46 40"><path d="M23 4 L28 16 L41 17 L31 26 L34 39 L23 32 L12 39 L15 26 L5 17 L18 16 Z" fill="#f2a65a"/></svg>',
}

// Top shelf first; titles are public-domain tales. Roots of books not yet written are a guess.
const BOOKS = [
  { id: 'match', lv: 3, t: '卖火柴的小女孩', by: '安徒生', c: '#7a3b4a', e: 'match', w: 44, h: 156, p: '大年夜的雪地里，一根火柴能点亮多少个梦？', r: 'lumin · flam · frig · -ate' },
  { id: 'swans', lv: 3, t: '野天鹅', by: '安徒生', c: '#3f5f7a', e: 'swan', w: 38, h: 146, p: '十一个哥哥变成了天鹅，她织完荨麻衣之前，一个字也不能说。', r: 'mut · sacr · tac · -ify' },
  { id: 'piper', lv: 3, t: '花衣魔笛手', by: '德国传说', c: '#7a5a2a', e: 'pipe', w: 40, h: 152, p: '吹笛人帮小城赶走了老鼠，小城却赖了账。', r: 'dict · duct · cred · contra-' },
  { id: 'mermaid', lv: 2, t: '海的女儿', by: '安徒生', c: '#2a6f86', e: 'mermaid', w: 46, h: 158, p: '小人鱼用声音换来一双腿。跟着她，从十五岁一直走到婚礼那一夜。', r: 'tele · scope · port · vis · press · mort …' },
  { id: 'emperor', lv: 2, t: '皇帝的新装', by: '安徒生', c: '#6a4a8a', e: 'crown', w: 40, h: 148, p: '一件「笨人看不见」的新衣服，全城的人都说好看。', r: 'spect · vid · -ous · in-' },
  { id: 'beanstalk', lv: 2, t: '杰克与魔豆', by: '英国民间故事', c: '#3f7a4a', e: 'bean', w: 42, h: 150, p: '一头奶牛换来一把豆子，豆茎一夜长到了云上。', r: 'scend · magn · -ify · de-' },
  { id: 'duckling', lv: 1, t: '丑小鸭', by: '安徒生', c: '#b07a2a', e: 'duck', w: 40, h: 144, p: '一只被大家嫌弃的小鸭子，熬过了一整个冬天。', r: 'un- · -ly · -ness · -en' },
  { id: 'pea', lv: 1, t: '豌豆公主', by: '安徒生', c: '#8a5a7a', e: 'pea', w: 38, h: 150, p: '二十床褥子底下的一颗豌豆，能认出真正的公主吗？', r: 'dis- · -able · -er · -est' },
  { id: 'hood', lv: 1, t: '小红帽', by: '格林兄弟', c: '#a8423a', e: 'hood', w: 42, h: 154, p: '去外婆家的路上，千万别跟狼说话。', r: 'pre- · over- · -ward · re-' },
]

// The reef study every picture book starts in: two corals, the bookcase, the desk.
const ROOM = [
  { id: 'c1', e: CORAL('#ff8f7a'), x: 4, y: 0, s: 14, z: 1 },
  { id: 'c2', e: CORAL('#ffbf69'), x: 97, y: 0, s: 8, z: 1 },
  { id: 'shelf', e: SHELF, x: 77, y: 6, s: 30, z: 1 },
  { id: 'desk', e: DESK, x: 38, y: 0, s: 30, z: 2 },
]

// The bookcase's opening: plays by itself on the first visit, can be skipped from the first second, and
// is replayed from the bookcase. The octopus knocks the old dictionary over, its affixes become
// monsters and dive into the books on the shelf, and the octopus picks up the page they left full of
// holes. Then the bookcase itself comes up. Pages share one room, so each starts where the last ended.
// Targets are spines on the shelf in the picture (see SHELF in art.js); the blue book is at x 81, y 44.
const SHELF_INTRO = (() => {
  const bubbles = [[45, 30, 0], [52, 26, 1.1], [40, 28, 2.2]].map(([x, y, d], k) =>
    ({ id: 'b' + k, e: BUBBLE, x, y, s: 1.8, z: 2, cls: 'ib-rise', st: `animation-delay:${d}s` }))
  const fallen = { id: 'dict', e: DICT, x: 44, y: 9, s: 20, z: 3, r: -26 }
  const spots = { mA: [26, 52], mB: [36, 70], mC: [52, 66], mD: [60, 40], less: [44, 44] }
  const monsters = [
    { id: 'mA', e: WIND('?'), s: 7 }, { id: 'mB', e: MONSTER('?', '#e9a23b'), s: 6 },
    { id: 'mC', e: MONSTER('?', '#4fb08a'), s: 6 }, { id: 'mD', e: MONSTER('?', '#d36b9a'), s: 6 },
    { id: 'less', e: MONSTER('-less', '#6d5a92'), s: 11 },
  ]
  const dives = { mA: [300, 69, 41], mB: [700, 72, 18], mC: [1100, 88, 18], mD: [1500, 86, 41] }
  const at = (m) => ({ ...m, x: spots[m.id][0], y: spots[m.id][1], z: m.id === 'less' ? 6 : 5, cls: 'bob' })
  // the books the monsters went into, glowing one after another on the last page
  const glows = [[69, 33], [72, 10], [88, 10], [86, 33], [81, 36]].map(([x, y], k) =>
    ({ id: 'g' + k, e: GLOW('#fff1c2'), x, y, s: 14, z: 7, o: 0, at: [[2700 + k * 420, { o: 1, dur: 250 }], [3400 + k * 420, { o: 0.55, dur: 700 }]] }))
  return [
    { bg: 'room', cap: '珊瑚礁深处有一间小书房，小章鱼在翻一本很老很老的词典。',
      items: [...ROOM, ...bubbles,
        { id: 'dict', e: DICT, x: 38, y: 12, s: 20, z: 3, cls: 'ib-reading' },
        { id: 'hero', e: HERO, x: 18, y: 10, s: 11, z: 4, cls: 'bob' }] },

    { bg: 'room', cap: '哎呀，词典被碰倒了！书页里的词缀跳了出来，变成一只只小怪物。',
      items: [...ROOM,
        { id: 'dict', e: DICT, x: 38, y: 12, s: 20, z: 3, at: [[350, { x: 44, y: 9, r: -26, dur: 500 }]] },
        { id: 'hero', e: HERO, x: 18, y: 10, s: 11, z: 4, cls: 'bob', at: [[150, { x: 24, dur: 400 }], [1900, { on: 'ib-jolt' }]] },
        ...monsters.map((m, k) => ({ ...m, x: 42, y: 16, s: 1, o: 0, z: m.id === 'less' ? 6 : 5, cls: 'bob',
          at: [[800 + k * 180, { x: spots[m.id][0], y: spots[m.id][1], s: m.s, o: 1, dur: 700 }]] }))] },

    { bg: 'room', cap: '它们钻进了书架上的一本本童话书。最大的那只，钻进了《海的女儿》。',
      items: [...ROOM.map((c) => c.id === 'shelf' ? { ...c, at: [[4000, { on: 'ib-jolt' }]] } : c), fallen,
        { id: 'hero', e: HERO, x: 24, y: 10, s: 11, z: 4, cls: 'bob', at: [[600, { x: 30, dur: 800 }]] },
        ...monsters.map(at).map((m) => {
          const d = dives[m.id]
          if (d) return { ...m, at: [[d[0], { x: d[1], y: d[2], s: 0.5, o: 0, dur: 900 }]] }
          return { ...m, at: [[2100, { x: 64, y: 54, dur: 700 }], [3000, { x: 81, y: 44, s: 0.5, o: 0, dur: 1000 }]] }
        }),
        { id: 'glow', e: GLOW(), x: 81, y: 36, s: 12, z: 7, o: 0, at: [[3900, { o: 1, dur: 300 }], [4500, { o: 0.35, dur: 600 }]] }] },

    { bg: 'room', ms: 6600, cap: '小章鱼捡起那页被挖空的词典。怪物藏在一本本书里，得一本一本去找回来。',
      items: [...ROOM, fallen,
        { id: 'page', e: HOLEPAGE, x: 54, y: 1, s: 8, z: 4, r: -12, at: [[1300, { x: 44, y: 24, s: 14, r: -6, dur: 900 }]] },
        { id: 'hero', e: HERO, x: 30, y: 10, s: 11, z: 5, cls: 'bob', at: [[300, { x: 44, y: 6, dur: 900 }], [1300, { x: 30, y: 24, dur: 900 }], [2500, { on: 'flip' }]] },
        ...glows] },
  ]
})()
const SHELF_HEAD = { tale: '开头', book: '珊瑚礁里的小书房', h2: '词缀怪逃走了', view: 'intro' }
