'use strict'
/* Art for Root Reef: every character and prop is drawn here, so a new look means changing one constant.
   Each piece is an inline SVG sized in em, so the stage scales it with the item's font size. */

// The player's companion, a stand-in until the site's own character is chosen by vote.
const HERO = `<svg viewBox="0 0 100 100" width="1em" height="1em" aria-hidden="true">
  <g fill="none" stroke="#1f9e88" stroke-width="9" stroke-linecap="round">
    <path d="M30 62 C22 75 15 80 9 77"/><path d="M40 66 C36 80 31 88 24 90"/><path d="M50 67 C50 82 53 90 59 92"/>
    <path d="M60 66 C67 79 71 86 79 86"/><path d="M70 62 C80 72 86 76 92 71"/></g>
  <path d="M23 63 C19 34 33 13 50 13 C67 13 81 34 77 63 C66 69 34 69 23 63 Z" fill="#2bb39b"/>
  <circle cx="35" cy="30" r="3" fill="#7fd8c6"/><circle cx="64" cy="26" r="2.4" fill="#7fd8c6"/><circle cx="69" cy="37" r="1.8" fill="#7fd8c6"/>
  <circle cx="40" cy="44" r="7.5" fill="#fff"/><circle cx="60" cy="44" r="7.5" fill="#fff"/>
  <circle cx="41.5" cy="45" r="3.8" fill="#16302f"/><circle cx="61.5" cy="45" r="3.8" fill="#16302f"/>
  <circle cx="43" cy="43.4" r="1.3" fill="#fff"/><circle cx="63" cy="43.4" r="1.3" fill="#fff"/>
  <path d="M45 55 Q50 59 55 55" fill="none" stroke="#16302f" stroke-width="2.2" stroke-linecap="round"/>
  <ellipse cx="32" cy="53" rx="4" ry="2.4" fill="#ff9e9e" opacity="0.55"/><ellipse cx="68" cy="53" rx="4" ry="2.4" fill="#ff9e9e" opacity="0.55"/>
</svg>`

// The little mermaid, facing right: silver-white hair, deep teal tail, a seaweed-green top.
// Kept clear of the film version on purpose: no red hair, no green tail, no shell top.
const MERMAID = `<svg viewBox="0 0 100 130" width="0.77em" height="1em" aria-hidden="true">
  <path d="M40 16 C26 20 22 40 25 58 C27 72 21 84 13 94 C28 93 38 82 42 68 C44 58 44 40 46 30 Z" fill="#dfe8ee"/>
  <path d="M36 30 C30 46 31 62 26 78" fill="none" stroke="#bccbd5" stroke-width="2" stroke-linecap="round"/>
  <path d="M43 62 C40 80 44 94 36 106 C33 110 30 113 28 115 L35 118 C46 110 55 98 57 84 C59 74 59 66 58 60 Z" fill="#1f5f73"/>
  <g fill="none" stroke="#3f97ab" stroke-width="1.6" stroke-linecap="round" opacity="0.9">
    <path d="M45 70 q3 3 6 0 q3 3 6 0"/><path d="M44 79 q3 3 6 0 q3 3 6 0"/><path d="M42 88 q3 3 6 0 q3 3 5 0"/><path d="M39 97 q3 3 6 0 q2 2 4 0"/></g>
  <path d="M31 113 C22 103 9 104 4 113 C14 112 21 116 26 120 C27 126 33 129 40 128 C35 123 34 118 35 115 Z" fill="#3f9aac"/>
  <path d="M44 40 C42 50 42 56 43 63 L58 63 C60 56 60 48 57 40 Z" fill="#f3d4be"/>
  <path d="M43 46 C47 49 55 49 59 46 L59.5 56 C57 58 55 55 52 57.5 C49 55 46 58 43 56 Z" fill="#5f8f4e"/>
  <path d="M56 43 C61 47 63 52 66 57" fill="none" stroke="#f3d4be" stroke-width="5" stroke-linecap="round"/>
  <rect x="48" y="36" width="7" height="7" rx="3" fill="#f3d4be"/>
  <circle cx="52" cy="27" r="12" fill="#f3d4be"/>
  <path d="M39 28 C37 15 46 10 54 11 C62 12 66 18 65 24 C58 19 49 20 42 30 Z" fill="#eef3f6"/>
  <path d="M40 22 C42 32 41 40 38 46" fill="none" stroke="#eef3f6" stroke-width="5" stroke-linecap="round"/>
  <ellipse cx="58" cy="28" rx="1.8" ry="2.4" fill="#1d3340"/><circle cx="58.6" cy="27.2" r="0.6" fill="#fff"/>
  <ellipse cx="59" cy="32.5" rx="2.6" ry="1.5" fill="#ff9e9e" opacity="0.5"/>
  <path d="M58 35 Q61 36.5 63 34.5" fill="none" stroke="#8a4b3c" stroke-width="1.3" stroke-linecap="round"/>
</svg>`

// The girl from the white house. Her saffron scarf comes back in level 7, so keep it easy to recognise.
const GIRL = `<svg viewBox="0 0 60 120" width="0.5em" height="1em" aria-hidden="true">
  <path d="M18 52 L42 52 L52 116 L8 116 Z" fill="#f7f3ea"/>
  <path d="M18 52 L42 52 L46 76 L14 76 Z" fill="#ece5d6"/>
  <circle cx="30" cy="30" r="12" fill="#f1cfb4"/>
  <path d="M17 30 C16 16 24 12 31 12 C39 12 44 18 43 28 C38 22 26 21 17 30 Z" fill="#3b2a22"/>
  <circle cx="30" cy="12" r="6" fill="#3b2a22"/>
  <circle cx="26" cy="31" r="1.4" fill="#2b1d16"/><circle cx="34" cy="31" r="1.4" fill="#2b1d16"/>
  <path d="M27 36 Q30 38 33 36" fill="none" stroke="#8a4b3c" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M17 46 C24 52 36 52 43 46 L44 53 C36 58 24 58 16 53 Z" fill="#f0a531"/>
  <path d="M38 52 L44 76 L37 74 L34 54 Z" fill="#e8952a"/>
</svg>`

// A three-masted sailing ship, the prince's, facing left. Its portholes glow for the party.
const SHIP = `<svg viewBox="0 0 120 100" width="1.2em" height="1em" aria-hidden="true">
  <g stroke="#4a2c1a" stroke-width="2.4" stroke-linecap="round"><path d="M33 66 V12"/><path d="M60 66 V6"/><path d="M86 66 V16"/></g>
  <g fill="#f4efe4"><path d="M24 18 Q33 24 42 18 L44 38 Q33 44 22 38 Z"/><path d="M23 42 Q33 47 43 42 L44 58 Q33 62 22 58 Z"/>
    <path d="M50 12 Q60 18 70 12 L72 34 Q60 40 48 34 Z"/><path d="M49 38 Q60 44 71 38 L72 58 Q60 63 48 58 Z"/>
    <path d="M78 22 Q86 27 94 22 L96 40 Q86 45 76 40 Z"/><path d="M77 44 Q86 48 95 44 L96 58 Q86 62 76 58 Z"/>
    <path d="M14 60 L33 30 L33 60 Z" opacity="0.9"/></g>
  <g fill="#d9534f"><path d="M33 12 L41 9 L33 6 Z"/><path d="M60 6 L68 3 L60 0 Z"/><path d="M86 16 L94 13 L86 10 Z"/></g>
  <path d="M6 64 L114 64 L102 86 L20 86 Z" fill="#7a4a2b"/><rect x="6" y="61" width="108" height="5" rx="2" fill="#5a3520"/>
  <g fill="#ffd77a"><circle cx="34" cy="74" r="2.6"/><circle cx="50" cy="74" r="2.6"/><circle cx="66" cy="74" r="2.6"/><circle cx="82" cy="74" r="2.6"/></g>
</svg>`

// The white house by the bay (a convent school in the original), drawn plain on purpose.
const HOUSE = `<svg viewBox="0 0 100 90" width="1.1em" height="1em" aria-hidden="true">
  <rect x="62" y="10" width="16" height="40" fill="#f7f4ee"/><path d="M60 12 L70 0 L80 12 Z" fill="#8aa0ad"/>
  <path d="M67 24 a3 3 0 0 1 6 0 V32 H67 Z" fill="#c9d4da"/>
  <rect x="8" y="38" width="84" height="50" fill="#f7f4ee"/><path d="M2 40 L50 18 L98 40 Z" fill="#8aa0ad"/>
  <path d="M42 88 V70 a8 8 0 0 1 16 0 V88 Z" fill="#b9a58a"/>
  <g fill="#c9d4da"><path d="M18 64 V56 a5 5 0 0 1 10 0 V64 Z"/><path d="M72 64 V56 a5 5 0 0 1 10 0 V64 Z"/></g>
</svg>`

// A sandy shore, rising to the right.
const BEACH = `<svg viewBox="0 0 100 34" width="1em" height="0.34em" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 34 C18 14 48 4 100 3 L100 34 Z" fill="#ead6a8"/><path d="M0 34 C18 18 44 10 100 9 L100 34 Z" fill="#e2c995"/>
</svg>`

// A gull in flight.
const GULL = `<svg viewBox="0 0 44 18" width="1em" height="0.41em" aria-hidden="true">
  <path d="M2 13 Q11 2 22 11 Q33 2 42 13" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M2 13 Q4 10 6 9 M42 13 Q40 10 38 9" fill="none" stroke="#5b6b75" stroke-width="3.4" stroke-linecap="round"/>
</svg>`

// A low sun sitting on the sea.
const SUN = `<svg viewBox="0 0 40 40" width="1em" height="1em" aria-hidden="true">
  <circle cx="20" cy="20" r="19" fill="#ffd99a" opacity="0.45"/><circle cx="20" cy="20" r="13" fill="#ffc46b"/></svg>`

// A firework burst: rays and sparks in one colour.
const FIREWORK = (c = '#ffd36b') => `<svg viewBox="0 0 60 60" width="1em" height="1em" aria-hidden="true">
  <g stroke="${c}" stroke-width="2.6" stroke-linecap="round">${Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2, r1 = 8, r2 = k % 2 ? 22 : 27
    return `<line x1="${30 + Math.cos(a) * r1}" y1="${30 + Math.sin(a) * r1}" x2="${30 + Math.cos(a) * r2}" y2="${30 + Math.sin(a) * r2}"/>`
  }).join('')}</g>
  <g fill="${c}">${Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2 + 0.26
    return `<circle cx="${30 + Math.cos(a) * 17}" cy="${30 + Math.sin(a) * 17}" r="1.6"/>`
  }).join('')}<circle cx="30" cy="30" r="3"/></g>
</svg>`

// An affix monster: a blob wearing its affix on its belly.
const MONSTER = (affix, body = '#5b4a7a') => `<svg viewBox="0 0 100 90" width="1em" height="0.9em" aria-hidden="true">
  <path d="M12 78 C6 40 26 8 50 8 C74 8 94 40 88 78 C82 72 76 84 70 78 C64 72 58 84 50 78 C42 72 36 84 30 78 C24 72 18 84 12 78 Z" fill="${body}"/>
  <path d="M30 20 L24 6 L38 16 Z M70 20 L76 6 L62 16 Z" fill="${body}"/>
  <circle cx="38" cy="34" r="8" fill="#ffe27a"/><circle cx="62" cy="34" r="8" fill="#ffe27a"/>
  <circle cx="39" cy="35" r="3.6" fill="#1b1030"/><circle cx="61" cy="35" r="3.6" fill="#1b1030"/>
  <path d="M30 26 L45 30 M70 26 L55 30" stroke="#1b1030" stroke-width="3" stroke-linecap="round"/>
  <path d="M40 48 L44 53 L48 48 L52 53 L56 48 L60 53" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>
  <rect x="24" y="57" width="52" height="17" rx="6" fill="#fff7db"/>
  <text x="50" y="70" text-anchor="middle" font-size="16" font-weight="800" fill="#4a3500" font-family="Inter, system-ui, sans-serif">${affix}</text>
</svg>`

// The wind monster: a swirl of air with a face, wearing ex- on its belly.
const WIND = (affix) => `<svg viewBox="0 0 110 90" width="1.2em" height="1em" aria-hidden="true">
  <path d="M20 66 C2 62 4 36 24 34 C26 14 52 6 66 20 C84 10 106 26 98 46 C110 58 98 76 82 72 C72 84 40 84 34 72 C28 74 22 70 20 66 Z" fill="#7d9cba"/>
  <g fill="none" stroke="#dbe7f2" stroke-width="3" stroke-linecap="round"><path d="M14 52 C24 48 30 54 24 58"/><path d="M90 30 C98 28 102 36 96 40"/></g>
  <circle cx="44" cy="38" r="7" fill="#fff"/><circle cx="68" cy="38" r="7" fill="#fff"/>
  <circle cx="46" cy="39" r="3.2" fill="#1b2a3a"/><circle cx="70" cy="39" r="3.2" fill="#1b2a3a"/>
  <ellipse cx="57" cy="50" rx="5" ry="3.4" fill="#1b2a3a"/>
  <rect x="31" y="58" width="50" height="17" rx="6" fill="#fff7db"/>
  <text x="56" y="71" text-anchor="middle" font-size="16" font-weight="800" fill="#4a3500" font-family="Inter, system-ui, sans-serif">${affix}</text>
</svg>`

// A dictionary scrap: what a tamed monster turns back into.
const PAPER = (affix) => `<svg viewBox="0 0 80 56" width="1em" height="0.7em" aria-hidden="true">
  <path d="M6 6 L72 4 L76 50 L8 52 Z" fill="#fbf4df" stroke="#d9c79a" stroke-width="2"/>
  <path d="M14 14 H40 M14 42 H30 M48 42 H66" stroke="#e2d3ab" stroke-width="2" stroke-linecap="round"/>
  <text x="41" y="34" text-anchor="middle" font-size="18" font-weight="800" fill="#4a3500" font-family="Inter, system-ui, sans-serif">${affix}</text>
</svg>`

// ---------- The opening picture book: the reef study, the old dictionary, the shelf of tales ----------

// A branch of coral.
const CORAL = (c = '#ff8f7a') => `<svg viewBox="0 0 60 80" width="0.75em" height="1em" aria-hidden="true">
  <g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round">
    <path d="M30 80 V30 M30 58 C20 54 15 46 15 32 M30 50 C40 46 45 38 45 24 M15 42 C9 38 7 31 8 22 M45 34 C51 30 53 24 52 15 M30 40 C27 33 26 27 28 18"/></g>
  <g fill="${c}"><circle cx="8" cy="20" r="4.5"/><circle cx="52" cy="13" r="4.5"/><circle cx="28" cy="16" r="4.5"/><circle cx="15" cy="30" r="4"/><circle cx="45" cy="22" r="4"/></g>
</svg>`

// A rising bubble.
const BUBBLE = `<svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
  <circle cx="10" cy="10" r="8.5" fill="#dff6f2" fill-opacity="0.18" stroke="#e8fbf8" stroke-width="1.6"/>
  <path d="M5.5 8 Q6.5 5 9.5 4.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`

// A flat rock the little octopus uses as a desk.
const DESK = `<svg viewBox="0 0 100 30" width="1em" height="0.3em" aria-hidden="true">
  <path d="M4 10 C4 5 96 5 96 10 L91 26 C70 31 30 31 9 26 Z" fill="#5e7f82"/>
  <path d="M4 10 C10 4 90 4 96 10 C80 15 20 15 4 10 Z" fill="#86a8a6"/>
  <path d="M20 20 q6 3 12 0 M62 22 q5 2 10 0" fill="none" stroke="#4d6b6e" stroke-width="2" stroke-linecap="round"/>
</svg>`

// The very old dictionary, lying open. Its .ib-leaf is the page the octopus keeps turning.
const DICT = `<svg viewBox="0 0 100 60" width="1em" height="0.6em" aria-hidden="true">
  <path d="M3 12 Q50 2 97 12 L97 56 Q50 48 3 56 Z" fill="#6e3f24"/>
  <path d="M50 14 C38 7 18 7 7 11 L7 52 C18 48 38 48 50 54 Z" fill="#efdfb8"/>
  <path d="M50 14 C62 7 82 7 93 11 L93 52 C82 48 62 48 50 54 Z" fill="#f6e8c6"/>
  <text x="28" y="27" text-anchor="middle" font-size="11" font-weight="800" fill="#8a5a2b" font-family="Georgia, serif">Aa</text>
  <g stroke="#cdb789" stroke-width="1.8" stroke-linecap="round"><path d="M14 34 H42 M14 40 H38 M14 46 H40"/><path d="M58 20 H86 M58 26 H82 M58 32 H86 M58 38 H80 M58 44 H84"/></g>
  <g class="ib-leaf"><path d="M50 14 C62 7 82 7 93 11 L93 52 C82 48 62 48 50 54 Z" fill="#fff4d6" stroke="#e2cf9f" stroke-width="1"/>
    <path d="M58 20 H86 M58 26 H80 M58 32 H86 M58 38 H84 M58 44 H78" stroke="#d8c493" stroke-width="1.8" stroke-linecap="round"/></g>
  <path d="M50 14 V54" stroke="#b89a62" stroke-width="1.6"/>
</svg>`

// The torn-out dictionary page: one hole per affix monster, laid out like the dictionary-page dialog
// (two by two, and one big hole along the bottom for -less).
const HOLEPAGE = (() => {
  const jag = (cx, cy, rx, ry, n, seed) => 'M' + Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2, w = 0.78 + 0.22 * Math.abs(Math.sin(seed + k * 2.3))
    return `${(cx + Math.cos(a) * rx * w).toFixed(1)} ${(cy + Math.sin(a) * ry * w).toFixed(1)}`
  }).join(' L') + ' Z'
  const holes = [jag(24, 32, 10, 9, 11, 1), jag(56, 32, 10, 9, 11, 4), jag(24, 56, 10, 9, 11, 7), jag(56, 56, 10, 9, 11, 2), jag(40, 81, 27, 9, 17, 5)]
  const edge = 'M4 6 L14 3 L22 6 L32 2 L44 5 L54 2 L66 5 L76 3 L77 18 L75 34 L78 52 L75 70 L78 96 L60 94 L48 97 L34 94 L20 97 L5 95 L3 76 L6 58 L3 40 L6 22 Z'
  return `<svg viewBox="0 0 80 100" width="0.8em" height="1em" aria-hidden="true">
  <defs><mask id="ib-holes"><rect width="80" height="100" fill="#fff"/><path d="${holes.join(' ')}" fill="#000"/></mask></defs>
  <path d="${edge}" fill="#fbf4df" stroke="#d9c79a" stroke-width="1.5" mask="url(#ib-holes)"/>
  <path d="M14 14 H44 M50 14 H66 M14 44 H32 M46 44 H66 M12 68 H30 M50 68 H68" stroke="#e2d3ab" stroke-width="2" stroke-linecap="round"/>
  <path d="${holes.join(' ')}" fill="none" stroke="#b89a5c" stroke-width="1.3" stroke-dasharray="2.5 2"/>
</svg>`
})()

// The shelf of fairy tales. The tall blue book (top shelf, sixth from the right) is The Little Mermaid:
// the opening scenes aim the monsters at it, so moving it means moving their targets in the tale file.
const SHELF = (() => {
  const book = (x, w, h, c, base) => `<rect x="${x}" y="${base - h}" width="${w}" height="${h}" rx="1" fill="${c}"/>
    <rect x="${x}" y="${base - h + 4}" width="${w}" height="1.6" fill="#fff" opacity="0.35"/><rect x="${x}" y="${base - 6}" width="${w}" height="1.6" fill="#fff" opacity="0.35"/>`
  const top = [[10, 8, 30, '#c0504d'], [19, 6, 26, '#e0a33b'], [26, 9, 32, '#3f8f6b'], [36, 7, 28, '#8a5aa8'], [44, 8, 30, '#d9774b'],
    [53, 7, 24, '#5a7fa0'], [61, 8, 31, '#b5475f'], [84, 7, 27, '#6f9b4a'], [92, 8, 30, '#c9a24a'], [101, 9, 25, '#7a6aa8']]
  const low = [[10, 9, 30, '#4f8fb0'], [20, 7, 34, '#c96b4a'], [28, 8, 28, '#e0b84f'], [37, 9, 32, '#5f9e7a'], [47, 7, 26, '#a85a7a'],
    [55, 8, 33, '#3f6f9b'], [64, 7, 29, '#d98a3b'], [86, 8, 31, '#8a6aa8'], [95, 7, 27, '#c0504d'], [103, 7, 30, '#4f9e8f']]
  return `<svg viewBox="0 0 120 100" width="1.2em" height="1em" aria-hidden="true">
  <rect x="2" y="2" width="116" height="96" rx="4" fill="#7a4e33"/><rect x="8" y="8" width="104" height="84" fill="#3f2a20"/>
  ${top.map((b) => book(...b, 46)).join('')}${low.map((b) => book(...b, 90)).join('')}
  <path d="M72 89 L84 65 L90 68 L78 90 Z" fill="#e8d5a6"/><path d="M74 89 L85 67" stroke="#c9b27c" stroke-width="1.2"/>
  <rect x="70" y="10" width="12" height="36" rx="1.2" fill="#2f6fb0"/>
  <rect x="70" y="13" width="12" height="1.8" fill="#f0c75e"/><rect x="70" y="41" width="12" height="1.8" fill="#f0c75e"/>
  <g font-size="5.4" font-weight="700" fill="#fff6dc" text-anchor="middle" font-family="'PingFang SC','Microsoft YaHei',sans-serif">
    <text x="76" y="21.5">海</text><text x="76" y="27.5">的</text><text x="76" y="33.5">女</text><text x="76" y="39.5">儿</text></g>
  <rect x="2" y="46" width="116" height="4" fill="#9a6a45"/><rect x="2" y="90" width="116" height="8" rx="2" fill="#9a6a45"/>
</svg>`
})()

// The Little Mermaid as a picture book, seen from the front, in two layers drawn to the same box so they
// stack exactly: BOOK_SPREAD is the open book (its left page fades in, class ib-lp), BOOK_COVER is the
// front cover on the right half, which swings open about the spine in the middle.
const BOOK_COVER = (title, author) => `<svg viewBox="0 0 140 90" width="1.556em" height="1em" aria-hidden="true">
  <rect x="70" y="2" width="68" height="86" rx="3" fill="#2f6fb0"/><rect x="70" y="2" width="5" height="86" fill="#255d96"/>
  <rect x="80" y="8" width="52" height="74" rx="2" fill="none" stroke="#f0c75e" stroke-width="1.2"/>
  <text x="106" y="38" text-anchor="middle" font-size="11" font-weight="800" fill="#fff6dc" font-family="'PingFang SC','Microsoft YaHei',sans-serif">${title}</text>
  <text x="106" y="49" text-anchor="middle" font-size="5.5" fill="#cfe2f4" font-family="'PingFang SC','Microsoft YaHei',sans-serif">${author}</text>
  <g fill="none" stroke="#9cc7ec" stroke-width="1.6" stroke-linecap="round"><path d="M86 66 q5 -4 10 0 q5 4 10 0 q5 -4 10 0 q5 4 10 0"/><path d="M86 72 q5 -4 10 0 q5 4 10 0 q5 -4 10 0 q5 4 10 0" opacity="0.6"/></g>
  <g fill="#cfe2f4"><circle cx="100" cy="58" r="1.6"/><circle cx="106" cy="55" r="1.1"/><circle cx="111" cy="58.5" r="1.4"/></g>
</svg>`
const BOOK_SPREAD = (left) => `<svg viewBox="0 0 140 90" width="1.556em" height="1em" aria-hidden="true">
  <defs><linearGradient id="ib-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98aa8"/><stop offset="0.55" stop-color="#f4a988"/><stop offset="0.56" stop-color="#3b8ea3"/><stop offset="1" stop-color="#1f5a6e"/></linearGradient></defs>
  <g class="ib-lp"><rect x="2" y="2" width="68" height="86" rx="3" fill="#255d96"/><path d="M6 6 H68 V84 H6 Z" fill="#f6e8c6"/>
    <text x="37" y="40" text-anchor="middle" font-size="7" font-weight="700" fill="#6b4a00" font-family="'PingFang SC','Microsoft YaHei',sans-serif">${left}</text>
    <path d="M18 50 H56 M22 56 H52" stroke="#d9c79a" stroke-width="1.4" stroke-linecap="round"/></g>
  <rect x="70" y="2" width="68" height="86" rx="3" fill="#255d96"/><path d="M70 6 H134 V84 H70 Z" fill="#fbf4df"/>
  <rect x="78" y="14" width="48" height="52" rx="2" fill="url(#ib-sky)"/>
  <circle cx="110" cy="42" r="5" fill="#ffc46b"/>
  <path d="M86 42 L104 42 L101 47 L89 47 Z" fill="#5a3520"/><path d="M91 41 V30 M98 41 V28" stroke="#5a3520" stroke-width="1"/>
  <path d="M92 31 L97 31 L97 39 L92 39 Z M85 33 L90 33 L90 40 L85 40 Z" fill="#f4efe4"/>
  <path d="M82 74 H122 M86 79 H118" stroke="#d9c79a" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M70 4 V86" stroke="#c9b27c" stroke-width="1.2"/>
</svg>`

// Soft light, for the moment a book swallows something.
const GLOW = (c = '#e6f4ff') => `<svg viewBox="0 0 100 100" width="1em" height="1em" aria-hidden="true">
  <defs><radialGradient id="ib-glow-${c.slice(1)}"><stop offset="0" stop-color="${c}" stop-opacity="0.95"/><stop offset="0.45" stop-color="${c}" stop-opacity="0.4"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
  <circle cx="50" cy="50" r="50" fill="url(#ib-glow-${c.slice(1)})"/></svg>`

// ---------- Levels 3–4: the grandmother, the polyp forest, the sea witch ----------
const FONT = "Inter, system-ui, sans-serif"
const plate = (x, y, w, affix) => `<rect x="${x}" y="${y}" width="${w}" height="17" rx="6" fill="#fff7db"/>
  <text x="${x + w / 2}" y="${y + 13}" text-anchor="middle" font-size="16" font-weight="800" fill="#4a3500" font-family="${FONT}">${affix}</text>`

// The grandmother, facing right (the stage flips her): white hair in a bun, a darker tail,
// and the row of oysters she wears on it to show her rank (a detail from the original).
const GRANDMA = `<svg viewBox="0 0 100 130" width="0.77em" height="1em" aria-hidden="true">
  <path d="M43 62 C40 80 44 94 36 106 C33 110 30 113 28 115 L35 118 C46 110 55 98 57 84 C59 74 59 66 58 60 Z" fill="#2c5566"/>
  <g fill="#ece6da" stroke="#b5ab98" stroke-width="0.8"><ellipse cx="51" cy="70" rx="3.2" ry="2.3"/><ellipse cx="50" cy="78" rx="3.2" ry="2.3"/><ellipse cx="48" cy="86" rx="3.2" ry="2.3"/><ellipse cx="45" cy="94" rx="3" ry="2.2"/><ellipse cx="41" cy="101" rx="2.8" ry="2"/></g>
  <path d="M31 113 C22 103 9 104 4 113 C14 112 21 116 26 120 C27 126 33 129 40 128 C35 123 34 118 35 115 Z" fill="#4a8395"/>
  <path d="M44 40 C42 50 42 56 43 63 L58 63 C60 56 60 48 57 40 Z" fill="#ecc9b0"/>
  <path d="M43 46 C47 49 55 49 59 46 L59.5 56 C57 58 55 55 52 57.5 C49 55 46 58 43 56 Z" fill="#a8707a"/>
  <path d="M56 43 C61 47 63 52 66 57" fill="none" stroke="#ecc9b0" stroke-width="5" stroke-linecap="round"/>
  <rect x="48" y="36" width="7" height="7" rx="3" fill="#ecc9b0"/>
  <circle cx="52" cy="27" r="12" fill="#ecc9b0"/>
  <path d="M40 28 C38 15 47 11 54 11 C62 12 66 18 65 23 C58 19 49 19 42 31 Z" fill="#f4f3ef"/>
  <circle cx="42" cy="13" r="7" fill="#f4f3ef"/><path d="M38 12 q4 -3 8 0" stroke="#d6d3cb" stroke-width="1.2" fill="none"/>
  <path d="M56 28 q2 -1.8 4 0" fill="none" stroke="#1d3340" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M55.5 24.5 q2.5 -1 5 0" fill="none" stroke="#c9a891" stroke-width="0.9"/>
  <ellipse cx="59" cy="32.5" rx="2.6" ry="1.5" fill="#ff9e9e" opacity="0.45"/>
  <path d="M57.5 35 Q60.5 36.8 63 34.8" fill="none" stroke="#8a4b3c" stroke-width="1.3" stroke-linecap="round"/>
</svg>`

// A little heart, for a feeling that a monster can stick its affix onto.
const HEART = `<svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
  <path d="M10 17 C2 11 2 4 7 4 C9 4 10 6 10 6 C10 6 11 4 13 4 C18 4 18 11 10 17 Z" fill="#a9cdee" stroke="#e8f3fc" stroke-width="1"/></svg>`

// A red sea-garden flower (the youngest sister grew red ones, round like the sun).
const FLOWER = `<svg viewBox="0 0 30 40" width="0.75em" height="1em" aria-hidden="true">
  <path d="M15 40 C14 30 16 24 15 18" stroke="#3f8f6b" stroke-width="2.4" fill="none"/><path d="M15 30 C10 28 8 24 8 22 C12 22 15 26 15 30 Z" fill="#3f8f6b"/>
  <g fill="#ff6b5a">${Array.from({ length: 6 }, (_, k) => { const a = (k / 6) * Math.PI * 2; return `<circle cx="${15 + Math.cos(a) * 6}" cy="${12 + Math.sin(a) * 6}" r="4.6"/>` }).join('')}</g>
  <circle cx="15" cy="12" r="4" fill="#ffd36b"/></svg>`

// A polyp: half plant, half animal, a head of grasping arms with an eye at every tip.
const POLYP = (c = '#6f9a74') => `<svg viewBox="0 0 60 100" width="0.6em" height="1em" aria-hidden="true">
  <path d="M30 100 C25 82 36 68 30 48" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>
  <g stroke="${c}" stroke-width="3.6" fill="none" stroke-linecap="round">${Array.from({ length: 7 }, (_, k) => {
    const a = ((-165 + k * 25) * Math.PI) / 180, tx = 30 + Math.cos(a) * 25, ty = 40 + Math.sin(a) * 25
    const cx = 30 + Math.cos(a + 0.5) * 14, cy = 40 + Math.sin(a + 0.5) * 14
    return `<path d="M30 40 Q${cx.toFixed(1)} ${cy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}"/>`
  }).join('')}</g>
  <ellipse cx="30" cy="42" rx="9" ry="7" fill="${c}"/>
  ${Array.from({ length: 7 }, (_, k) => {
    const a = ((-165 + k * 25) * Math.PI) / 180, tx = 30 + Math.cos(a) * 25, ty = 40 + Math.sin(a) * 25
    return `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="3.3" fill="#f3f7e8"/><circle cx="${(tx + 0.6).toFixed(1)}" cy="${ty.toFixed(1)}" r="1.6" fill="#1b2a20"/>`
  }).join('')}
</svg>`

// The -ful monster: a polyp grown into a blob, its arms (and their eyes) waving over its head.
const POLYPMON = (affix) => `<svg viewBox="0 0 100 96" width="1.04em" height="1em" aria-hidden="true">
  <g stroke="#8cc084" stroke-width="5" fill="none" stroke-linecap="round">
    <path d="M30 34 Q16 22 12 6"/><path d="M40 28 Q34 14 36 2"/><path d="M60 28 Q66 14 64 2"/><path d="M70 34 Q84 22 88 6"/></g>
  <g fill="#f3f7e8"><circle cx="12" cy="6" r="5"/><circle cx="36" cy="3" r="5"/><circle cx="64" cy="3" r="5"/><circle cx="88" cy="6" r="5"/></g>
  <g fill="#1b2a20"><circle cx="13" cy="6" r="2.4"/><circle cx="37" cy="3" r="2.4"/><circle cx="65" cy="3" r="2.4"/><circle cx="89" cy="6" r="2.4"/></g>
  <path d="M14 90 C8 54 26 26 50 26 C74 26 92 54 86 90 C80 84 74 94 68 88 C62 82 56 94 50 88 C44 82 38 94 32 88 C26 82 20 94 14 90 Z" fill="#8cc084"/>
  <circle cx="39" cy="48" r="8" fill="#ffe27a"/><circle cx="61" cy="48" r="8" fill="#ffe27a"/>
  <circle cx="40" cy="49" r="3.6" fill="#1b1030"/><circle cx="60" cy="49" r="3.6" fill="#1b1030"/>
  <path d="M31 40 L46 44 M69 40 L54 44" stroke="#1b1030" stroke-width="3" stroke-linecap="round"/>
  <path d="M41 60 L45 65 L49 60 L53 65 L57 60" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>
  ${plate(24, 69, 52, affix)}
</svg>`

// A jellyfish you can see straight through.
const JELLY = `<svg viewBox="0 0 50 70" width="0.71em" height="1em" aria-hidden="true">
  <g fill="none" stroke="#e8f8ff" stroke-width="1.6" stroke-linecap="round" opacity="0.7">
    <path d="M14 29 q-3 8 0 16 q3 8 0 16"/><path d="M22 30 q3 9 0 18 q-3 8 0 16"/><path d="M30 30 q-3 9 0 18 q3 8 0 14"/><path d="M38 29 q3 8 0 16 q-3 7 0 13"/></g>
  <path d="M5 28 C5 9 45 9 45 28 C40 31 35 27 30 30 C25 27 20 31 15 27 C10 30 8 28 5 28 Z" fill="#dff4ff" fill-opacity="0.32" stroke="#eefaff" stroke-width="1.6"/>
  <path d="M13 21 C17 13 33 13 37 21" stroke="#fff" stroke-width="1.6" fill="none" opacity="0.7"/>
</svg>`

// A dark hole in a rock: in, or not in?
const HOLE = `<svg viewBox="0 0 100 60" width="1em" height="0.6em" aria-hidden="true">
  <path d="M2 60 C6 30 30 6 52 6 C76 6 96 30 98 60 Z" fill="#41554f"/>
  <path d="M14 40 C22 22 36 14 50 13" stroke="#5f7770" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M30 60 C30 36 40 25 52 25 C64 25 72 38 72 60 Z" fill="#05090a"/>
</svg>`

// Old bones, far off among the polyps. Kept faint on purpose.
const BONES = `<svg viewBox="0 0 60 24" width="1em" height="0.4em" aria-hidden="true"><g fill="#cfd6cf" opacity="0.5">
  <g transform="rotate(10 30 12)"><rect x="12" y="10" width="32" height="4" rx="2"/><circle cx="12" cy="10" r="3"/><circle cx="12" cy="14" r="3"/><circle cx="44" cy="10" r="3"/><circle cx="44" cy="14" r="3"/></g>
  <g transform="rotate(-24 30 14)"><rect x="18" y="12" width="26" height="3.5" rx="1.7"/><circle cx="18" cy="12" r="2.6"/><circle cx="18" cy="15.5" r="2.6"/><circle cx="44" cy="12" r="2.6"/><circle cx="44" cy="15.5" r="2.6"/></g>
</g></svg>`

// The witch's house, knocked together from a wrecked ship's planks and a broken mast.
const WRECKHOUSE = `<svg viewBox="0 0 120 100" width="1.2em" height="1em" aria-hidden="true">
  <path d="M70 48 L86 4" stroke="#4a2c1a" stroke-width="4" stroke-linecap="round"/>
  <path d="M84 10 L106 19 L99 28 L104 37 L80 32 Z" fill="#b9b09a" opacity="0.85"/>
  <path d="M10 96 L14 50 Q60 34 106 50 L110 96 Z" fill="#5a3e2b"/>
  <g stroke="#3f2a1c" stroke-width="1.6"><path d="M13 62 Q60 50 107 62"/><path d="M12 74 Q60 64 108 74"/><path d="M11 86 Q60 78 109 86"/><path d="M40 44 L36 96 M82 44 L86 96"/></g>
  <circle cx="60" cy="76" r="13" fill="#1c140e"/><circle cx="60" cy="76" r="13" fill="none" stroke="#8a6a3a" stroke-width="2.4"/>
  <circle cx="26" cy="62" r="4.5" fill="#b8e07a" opacity="0.8"/><circle cx="94" cy="62" r="4.5" fill="#b8e07a" opacity="0.8"/>
  <g stroke="#4f7a4a" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M20 52 q-3 8 0 16"/><path d="M98 52 q3 9 0 18"/><path d="M50 42 q-2 6 0 12"/></g>
</svg>`

// The sea witch, sitting on a stool from a wreck and facing left. Drawn well away from the film's
// witch on purpose: a thin old woman, long grey-green kelp hair, a cloak of fishing net. No tentacles.
const WITCH = `<svg viewBox="0 0 80 110" width="0.727em" height="1em" aria-hidden="true">
  <g stroke="#6f8a5f" stroke-width="4.2" fill="none" stroke-linecap="round">
    <path d="M44 22 C56 34 50 52 58 66 C62 74 58 82 62 92"/><path d="M46 26 C60 40 56 58 64 72"/><path d="M42 24 C48 40 44 60 50 80"/></g>
  <rect x="22" y="90" width="44" height="7" rx="2" fill="#5a3e2b"/><path d="M26 97 L24 110 M62 97 L64 110" stroke="#4a2c1a" stroke-width="3"/>
  <path d="M30 40 Q22 68 18 92 L64 92 Q58 68 50 40 Z" fill="#3d4a3f"/>
  <g stroke="#7c8f75" stroke-width="1" opacity="0.8"><path d="M24 60 L48 90 M26 50 L58 88 M30 42 L60 78 M22 74 L36 92"/><path d="M58 62 L32 92 M54 48 L22 86 M50 40 L24 70 M62 78 L50 92"/></g>
  <path d="M30 46 C24 54 22 60 24 64" stroke="#d8cfb4" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M22 60 L16 108" stroke="#7a5a3a" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M16 56 q6 -6 12 0 q-6 4 -12 0 Z" fill="#e8d5a6"/>
  <circle cx="38" cy="29" r="11" fill="#d8cfb4"/>
  <path d="M28 25 C28 14 40 12 47 18 C49 22 48 26 47 28 C42 22 34 20 28 25 Z" fill="#7f9a6c"/>
  <circle cx="33" cy="29" r="1.6" fill="#1f2a1c"/><path d="M30.5 26 q2.5 -1.6 5 0" stroke="#5a5240" stroke-width="1" fill="none"/>
  <path d="M28 30 L24 34 L28.5 33.5" fill="#cfc4a6" stroke="#b4a886" stroke-width="0.8"/>
  <path d="M29 37 q4 1.6 7 -0.6" stroke="#6b4a3a" stroke-width="1.2" fill="none" stroke-linecap="round"/>
  <path d="M40 34 q3 1 4 -1 M41 23 q3 -1 5 1" stroke="#b9ae90" stroke-width="0.8" fill="none"/>
</svg>`

// The -ive monster: one of the water snakes the witch keeps, coiled up, its affix on its coils.
const SNAKE = (affix) => `<svg viewBox="0 0 100 90" width="1.11em" height="1em" aria-hidden="true">
  <ellipse cx="50" cy="78" rx="40" ry="11" fill="#3f8a7c"/><ellipse cx="50" cy="67" rx="32" ry="10" fill="#4fa696"/><ellipse cx="54" cy="57" rx="22" ry="8" fill="#5cb8a6"/>
  <path d="M64 54 C74 40 70 26 58 20" stroke="#5cb8a6" stroke-width="11" fill="none" stroke-linecap="round"/>
  <ellipse cx="50" cy="19" rx="13" ry="8.5" fill="#5cb8a6"/>
  <path d="M38 22 L28 22 M28 22 L24 19 M28 22 L24 25" stroke="#d9534f" stroke-width="1.8" stroke-linecap="round"/>
  <ellipse cx="46" cy="15" rx="3.6" ry="3" fill="#ffe27a"/><rect x="45.3" y="12.6" width="1.4" height="4.8" rx="0.7" fill="#1b1030"/>
  <path d="M41 11 L50 13" stroke="#1b1030" stroke-width="2.4" stroke-linecap="round"/>
  <g fill="none" stroke="#7fd3c2" stroke-width="1.4" opacity="0.8"><path d="M20 80 q4 -3 8 0 M72 80 q4 -3 8 0 M28 68 q4 -3 8 0 M66 68 q4 -3 8 0"/></g>
  ${plate(26, 61, 48, affix)}
</svg>`

// A pair of scales: weigh it, and see what it costs.
const SCALE = `<svg viewBox="0 0 100 80" width="1.25em" height="1em" aria-hidden="true">
  <path d="M36 78 L64 78 L57 69 L43 69 Z" fill="#8a6a3a"/><rect x="48" y="16" width="4" height="55" fill="#a07c43"/>
  <rect x="12" y="15" width="76" height="3.6" rx="1.6" fill="#c9a24a"/><circle cx="50" cy="14" r="4.2" fill="#e0b84f"/>
  <g stroke="#c9a24a" stroke-width="1.1"><path d="M17 18 L8 44 M17 18 L26 44 M83 18 L74 44 M83 18 L92 44"/></g>
  <path d="M5 44 Q17 54 29 44 Z M71 44 Q83 54 95 44 Z" fill="#e0b84f"/>
</svg>`

// A potion bottle: empty glass, or filled with the finished potion, clear as water and bright as a star.
const POTION = (full) => `<svg viewBox="0 0 30 44" width="0.68em" height="1em" aria-hidden="true">
  ${full ? '<circle cx="15" cy="28" r="15" fill="#f4fbff" opacity="0.35"/>' : ''}
  <rect x="11" y="2" width="8" height="5" rx="1.4" fill="#a0784a"/>
  <path d="M12 7 H18 V15 C25 18 27 23 27 29 C27 37 22 42 15 42 C8 42 3 37 3 29 C3 23 5 18 12 15 Z" fill="${full ? '#e8f7ff' : '#cfe3ea'}" fill-opacity="${full ? 0.95 : 0.25}" stroke="#e6f3f7" stroke-width="1.4"/>
  ${full ? '<path d="M15 22 L16.4 27.6 L22 29 L16.4 30.4 L15 36 L13.6 30.4 L8 29 L13.6 27.6 Z" fill="#ffffff"/>' : ''}
  <path d="M8 26 Q8 21 12 19" stroke="#fff" stroke-width="1.4" fill="none" opacity="0.7"/>
</svg>`

// The little bottle her voice goes into. Full, it holds a few glowing notes.
const VBOTTLE = (full) => `<svg viewBox="0 0 30 40" width="0.75em" height="1em" aria-hidden="true">
  ${full ? '<circle cx="15" cy="25" r="14" fill="#fff1c2" opacity="0.4"/>' : ''}
  <rect x="11" y="2" width="8" height="5" rx="1.4" fill="#a0784a"/>
  <path d="M12 7 H18 V12 C23 14 25 18 25 24 C25 32 21 37 15 37 C9 37 5 32 5 24 C5 18 7 14 12 12 Z" fill="#cfe9f2" fill-opacity="0.3" stroke="#e6f3f7" stroke-width="1.4"/>
  ${full ? '<g fill="#ffd36b" font-size="9" font-weight="700" font-family="sans-serif"><text x="8" y="27">♪</text><text x="15" y="33">♫</text><text x="15" y="22">♪</text></g>' : ''}
</svg>`

// The witch's cauldron over a cold blue fire.
const CAULDRON = `<svg viewBox="0 0 100 70" width="1.43em" height="1em" aria-hidden="true">
  <g fill="#6fd3c3" opacity="0.9"><path d="M30 70 C26 60 34 56 32 48 C40 56 40 62 38 70 Z"/><path d="M48 70 C44 58 52 52 50 44 C60 54 58 62 56 70 Z"/><path d="M64 70 C62 60 68 56 68 50 C74 58 74 64 72 70 Z"/></g>
  <path d="M14 26 C14 54 30 64 50 64 C70 64 86 54 86 26 Z" fill="#2b2f2c"/>
  <ellipse cx="50" cy="26" rx="38" ry="8" fill="#3c423e"/><ellipse cx="50" cy="26" rx="32" ry="5.5" fill="#5f8a6a"/>
  <path d="M20 40 Q30 46 40 44" stroke="#454b47" stroke-width="2" fill="none"/>
</svg>`

// Steam that keeps changing shape (a fish, a flower, a swirl): the .ib-st groups take turns.
const STEAM = `<svg viewBox="0 0 60 60" width="1em" height="1em" aria-hidden="true"><g fill="none" stroke="#eef6f0" stroke-width="2.6" stroke-linecap="round">
  <g class="ib-st"><path d="M14 30 C22 18 40 18 46 30 C40 42 22 42 14 30 Z"/><path d="M14 30 L4 22 M14 30 L4 38"/><circle cx="38" cy="28" r="1.6" fill="#eef6f0"/></g>
  <g class="ib-st">${Array.from({ length: 5 }, (_, k) => { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; return `<circle cx="${(30 + Math.cos(a) * 11).toFixed(1)}" cy="${(30 + Math.sin(a) * 11).toFixed(1)}" r="7"/>` }).join('')}<circle cx="30" cy="30" r="3.5"/></g>
  <g class="ib-st"><path d="M30 30 C30 26 36 26 36 31 C36 38 24 38 24 30 C24 20 42 20 42 31 C42 44 18 44 18 30"/></g>
</g></svg>`

// The sea king's palace, coral walls and amber windows; lit, or dark for the night she leaves.
const PALACE = (lit) => {
  const w = lit ? '#ffc861' : '#2e2724'
  return `<svg viewBox="0 0 120 90" width="1.33em" height="1em" aria-hidden="true">
  <rect x="14" y="40" width="22" height="50" fill="#b9675a"/><rect x="84" y="40" width="22" height="50" fill="#b9675a"/><rect x="34" y="28" width="52" height="62" fill="#c9786a"/>
  <path d="M10 42 Q25 24 40 42 Z M80 42 Q95 24 110 42 Z" fill="#e8d6c0"/><path d="M30 30 Q60 0 90 30 Z" fill="#efe0cc"/>
  <g fill="${w}"><rect x="21" y="52" width="8" height="12" rx="4"/><rect x="91" y="52" width="8" height="12" rx="4"/><rect x="44" y="40" width="10" height="14" rx="5"/><rect x="66" y="40" width="10" height="14" rx="5"/><path d="M52 90 V72 a8 8 0 0 1 16 0 V90 Z"/></g>
</svg>`
}

// Small round signs for the witch's three warnings: blades underfoot, no way home, sea foam.
const ICON = (kind) => `<svg viewBox="0 0 40 40" width="1em" height="1em" aria-hidden="true">
  <circle cx="20" cy="20" r="18" fill="#fffaf0" stroke="#e0c27a" stroke-width="2"/>
  ${{
    blade: '<path d="M9 33 L13 21 L17 33 Z M17 33 L21 19 L25 33 Z M25 33 L29 21 L33 33 Z" fill="#8a97a3"/><ellipse cx="21" cy="13" rx="8" ry="4" fill="#f1cfb4"/><g fill="#f1cfb4"><circle cx="13.5" cy="10" r="1.8"/><circle cx="17" cy="8.6" r="1.8"/></g>',
    home: '<path d="M8 22 q4 -4 8 0 q4 4 8 0 q4 -4 8 0" stroke="#3b8ea3" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M12 12 L28 28 M28 12 L12 28" stroke="#d9534f" stroke-width="3" stroke-linecap="round"/>',
    foam: '<g fill="#e8f6fb" stroke="#7fb7d0" stroke-width="1.6"><circle cx="15" cy="23" r="6"/><circle cx="25" cy="17" r="5"/><circle cx="26" cy="28" r="3.6"/><circle cx="14" cy="12" r="2.6"/></g>',
  }[kind]}
</svg>`

// A sparkle: the witch's "eyes that can speak".
const SPARK = `<svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
  <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill="#fff6c9"/></svg>`

// ---------- Levels 5–6: the palace on land, the dance ----------

// The prince's palace on the shore, white marble, its wide steps running down into the sea.
const PALACE_LAND = `<svg viewBox="0 0 140 100" width="1.4em" height="1em" aria-hidden="true">
  <rect x="44" y="30" width="86" height="46" fill="#f4f0e8"/><path d="M38 32 L87 8 L136 32 Z" fill="#dcd5c8"/>
  <g fill="#e6e0d4">${[52, 66, 80, 94, 108, 122].map((x) => `<rect x="${x - 3}" y="34" width="6" height="40"/>`).join('')}</g>
  <path d="M80 76 V60 a7 7 0 0 1 14 0 V76 Z" fill="#b9a58a"/>
  <g fill="#ece7dc" stroke="#cfc6b6" stroke-width="0.8">
    <path d="M30 76 H132 V82 H30 Z"/><path d="M20 82 H132 V88 H20 Z"/><path d="M10 88 H132 V94 H10 Z"/><path d="M0 94 H132 V100 H0 Z"/></g>
</svg>`

// The little mermaid with legs: the same silver hair, a seaweed-green dress, bare feet. Facing right.
const GIRLFORM = `<svg viewBox="0 0 60 130" width="0.46em" height="1em" aria-hidden="true">
  <path d="M22 16 C10 22 8 44 12 62 C14 74 10 84 8 92 C18 88 24 78 26 66 C28 54 28 38 30 28 Z" fill="#dfe8ee"/>
  <path d="M24 46 C20 70 16 96 14 112 L46 112 C44 96 40 70 36 46 Z" fill="#5f8f4e"/>
  <path d="M24 46 C26 50 34 50 36 46 L37 58 C33 60 27 60 23 58 Z" fill="#4f7d40"/>
  <path d="M18 104 Q30 108 42 104" stroke="#4f7d40" stroke-width="1.6" fill="none"/>
  <g fill="#f3d4be"><rect x="21" y="112" width="5" height="12" rx="2"/><rect x="34" y="112" width="5" height="12" rx="2"/>
    <ellipse cx="22.5" cy="125" rx="4.6" ry="2.4"/><ellipse cx="38.5" cy="125" rx="4.6" ry="2.4"/></g>
  <path d="M35 49 C41 55 43 62 45 68" fill="none" stroke="#f3d4be" stroke-width="4.4" stroke-linecap="round"/>
  <rect x="27" y="35" width="6" height="8" rx="3" fill="#f3d4be"/>
  <circle cx="31" cy="26" r="11" fill="#f3d4be"/>
  <path d="M19 27 C17 14 26 9 33 10 C41 11 45 17 44 23 C37 18 28 19 21 30 Z" fill="#eef3f6"/>
  <path d="M20 22 C22 32 21 40 18 46" fill="none" stroke="#eef3f6" stroke-width="5" stroke-linecap="round"/>
  <ellipse cx="36.5" cy="27" rx="1.8" ry="2.4" fill="#1d4a6a"/><circle cx="37.1" cy="26.2" r="0.6" fill="#fff"/>
  <ellipse cx="37.5" cy="31.5" rx="2.4" ry="1.4" fill="#ff9e9e" opacity="0.5"/>
  <path d="M36.5 34 Q39 35.2 41 33.6" fill="none" stroke="#8a4b3c" stroke-width="1.2" stroke-linecap="round"/>
</svg>`

// A music note, for a voice (or a song) that can be labelled.
const NOTE = (c = '#ffe08a') => `<svg viewBox="0 0 24 30" width="0.8em" height="1em" aria-hidden="true">
  <path d="M10 4 L22 1 V20" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M10 4 V24" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>
  <ellipse cx="6.5" cy="24.5" rx="5" ry="3.8" fill="${c}"/><ellipse cx="18.5" cy="20.5" rx="5" ry="3.8" fill="${c}"/></svg>`

// A lady of the court, singing. Facing right.
const COURTIER = (dress = '#c9786a', hair = '#6b4a2b') => `<svg viewBox="0 0 50 120" width="0.42em" height="1em" aria-hidden="true">
  <path d="M18 44 C14 70 8 96 6 118 L44 118 C42 96 36 70 32 44 Z" fill="${dress}"/>
  <path d="M18 44 C20 48 30 48 32 44 L33 56 C29 58 21 58 17 56 Z" fill="#fff" opacity="0.35"/>
  <path d="M31 48 C36 52 38 56 40 60" fill="none" stroke="#f1cfb4" stroke-width="4" stroke-linecap="round"/>
  <rect x="22" y="34" width="6" height="8" rx="3" fill="#f1cfb4"/>
  <circle cx="25" cy="25" r="10.5" fill="#f1cfb4"/>
  <path d="M14 26 C12 13 22 9 28 10 C36 11 38 17 37 21 C31 17 22 18 16 30 Z" fill="${hair}"/><circle cx="17" cy="14" r="6" fill="${hair}"/>
  <ellipse cx="30" cy="25" rx="1.5" ry="2" fill="#2b1d16"/>
  <ellipse cx="31" cy="31.5" rx="2.2" ry="2.6" fill="#8a4b3c"/>
</svg>`

// A swan on the water, seen through the window.
const SWAN = `<svg viewBox="0 0 60 40" width="1.5em" height="1em" aria-hidden="true">
  <path d="M8 30 C10 20 24 18 36 22 C40 14 38 8 42 4 C46 1 52 4 50 8 C46 6 44 10 46 16 C48 24 46 32 38 34 L14 34 C10 34 8 32 8 30 Z" fill="#ffffff"/>
  <path d="M50 8 L56 9 L50 11 Z" fill="#f0a531"/><circle cx="47" cy="7" r="1" fill="#1b2a3a"/>
  <path d="M14 26 C22 22 30 24 34 28" stroke="#dfe6ea" stroke-width="2" fill="none"/>
  <path d="M2 36 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0" stroke="#9cc7ec" stroke-width="1.8" fill="none"/>
</svg>`

// An arched window looking out on the sea.
const WINDOW = `<svg viewBox="0 0 60 80" width="0.75em" height="1em" aria-hidden="true">
  <path d="M6 80 V30 a24 24 0 0 1 48 0 V80 Z" fill="#c7a77a"/>
  <path d="M11 76 V31 a19 19 0 0 1 38 0 V76 Z" fill="#cfe4ec"/>
  <path d="M11 54 H49 V76 H11 Z" fill="#5fadb7"/>
  <path d="M30 12 V76 M11 46 H49" stroke="#c7a77a" stroke-width="2"/>
</svg>`

// A tall candlestick with three flames.
const CANDLES = `<svg viewBox="0 0 40 100" width="0.4em" height="1em" aria-hidden="true">
  <path d="M14 100 L26 100 L22 92 L18 92 Z" fill="#c9a24a"/><rect x="19" y="40" width="2.4" height="54" fill="#c9a24a"/>
  <path d="M6 40 Q20 50 34 40" stroke="#c9a24a" stroke-width="2.4" fill="none"/>
  <g fill="#fbf4df"><rect x="4" y="26" width="5" height="14" rx="1"/><rect x="17.7" y="22" width="5" height="18" rx="1"/><rect x="31" y="26" width="5" height="14" rx="1"/></g>
  <g fill="#ffc861"><path d="M6.5 25 C4 21 6 17 6.5 15 C9 18 9 22 6.5 25 Z"/><path d="M20.2 21 C17.7 17 19.7 13 20.2 11 C22.7 14 22.7 18 20.2 21 Z"/><path d="M33.5 25 C31 21 33 17 33.5 15 C36 18 36 22 33.5 25 Z"/></g>
</svg>`

// The five older sisters, far off, three of them risen above the night sea to sing.
const SISTERS = `<svg viewBox="0 0 100 40" width="2.5em" height="1em" aria-hidden="true">
  ${[[18, '#e8c66a'], [50, '#6b4a2b'], [82, '#2b2522']].map(([x, h]) => `
  <path d="M${x - 9} 40 C${x - 9} 30 ${x + 9} 30 ${x + 9} 40 Z" fill="#cdb8a4"/>
  <circle cx="${x}" cy="22" r="7" fill="#e9cdb6"/>
  <path d="M${x - 8} 24 C${x - 9} 12 ${x + 9} 12 ${x + 8} 24 L${x + 9} 36 L${x + 5} 30 C${x + 4} 22 ${x - 4} 22 ${x - 5} 30 L${x - 9} 36 Z" fill="${h}"/>
  <path d="M${x - 3} 23.5 q1.2 1 2.4 0 M${x + 1} 23.5 q1.2 1 2.4 0" stroke="#3a2a22" stroke-width="0.9" fill="none"/>
  <path d="M${x - 1.6} 27.5 q1.6 -1.2 3.2 0" stroke="#8a4b3c" stroke-width="0.9" fill="none"/>`).join('')}
  <path d="M0 38 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 4 0" stroke="#7fa6c4" stroke-width="1.6" fill="none"/>
</svg>`

// The moon.
const MOON = `<svg viewBox="0 0 40 40" width="1em" height="1em" aria-hidden="true">
  <circle cx="20" cy="20" r="19" fill="#fff6dc" opacity="0.2"/><circle cx="20" cy="20" r="12" fill="#fff3cf"/>
  <circle cx="16" cy="17" r="2.2" fill="#ece0b8"/><circle cx="23" cy="24" r="1.6" fill="#ece0b8"/></svg>`

// The prince, full length, facing left: light brown hair, a thin gold circlet, a navy coat with gold trim.
// (Levels 1–2 still use the 🤴 emoji: there he is far off on a ship, or in the water.)
const PRINCE = `<svg viewBox="0 0 60 140" width="0.43em" height="1em" aria-hidden="true">
  <path d="M22 96 L21 128 L28 128 L30 100 L32 128 L39 128 L38 96 Z" fill="#3a3a4a"/>
  <path d="M19 128 h10 v6 h-12 Z M31 128 h10 l2 6 h-12 Z" fill="#4a2c1a"/>
  <path d="M17 50 C15 70 15 88 18 100 L42 100 C45 88 45 70 43 50 Z" fill="#2f4a7a"/>
  <path d="M30 50 V100" stroke="#e0b84f" stroke-width="1.4"/><g fill="#e0b84f"><circle cx="27" cy="60" r="1.3"/><circle cx="27" cy="70" r="1.3"/><circle cx="27" cy="80" r="1.3"/></g>
  <path d="M17 98 H43" stroke="#e0b84f" stroke-width="1.6"/>
  <path d="M24 48 L30 58 L36 48 Z" fill="#f6f1e6"/>
  <path d="M18 54 C13 64 12 74 13 82" stroke="#2f4a7a" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="13" cy="84" r="3" fill="#f1cfb4"/>
  <rect x="26" y="38" width="8" height="10" rx="3" fill="#f1cfb4"/>
  <circle cx="30" cy="29" r="12" fill="#f1cfb4"/>
  <path d="M17 30 C15 16 25 12 32 13 C41 14 45 21 43 31 C40 25 36 22 30 22 C25 22 20 25 17 30 Z" fill="#8a5a32"/>
  <path d="M41 24 C44 30 43 36 41 40" stroke="#8a5a32" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M19 19 L22 13 L25 18 L30 11 L35 18 L38 13 L41 19 Z" fill="#e0b84f"/>
  <ellipse cx="24" cy="30" rx="1.6" ry="2.1" fill="#2b1d16"/>
  <path d="M19 28 L17.5 32 L20 32.5" fill="none" stroke="#d9b49a" stroke-width="1"/>
  <path d="M21 36 q2.6 1.4 5 0" stroke="#8a4b3c" stroke-width="1.2" fill="none" stroke-linecap="round"/>
</svg>`

// ---------- Levels 7–8: the voyage, the wedding night, the daughters of the air ----------

// The ship's deck, seen from on board: planks underfoot and the rail behind. Width 5em, so s ≈ 20 spans the stage.
const DECK = `<svg viewBox="0 0 200 40" width="5em" height="0.5em" preserveAspectRatio="none" aria-hidden="true">
  <rect x="0" y="2" width="200" height="3" fill="#5a3520"/>
  <g fill="#6e4429">${Array.from({ length: 21 }, (_, k) => `<rect x="${k * 10 - 1}" y="5" width="2.4" height="10"/>`).join('')}</g>
  <path d="M0 15 H200 V40 H0 Z" fill="#9a6a45"/>
  <g stroke="#7f5537" stroke-width="0.8">${[20, 26, 33].map((y) => `<path d="M0 ${y} H200"/>`).join('')}</g>
</svg>`

// The mainmast with its ropes running down to the deck: the mis- monster's playground.
const MAST = `<svg viewBox="0 0 100 100" width="1em" height="1em" aria-hidden="true">
  <g stroke="#3f2a1c" stroke-width="0.7" fill="none"><path d="M50 4 L4 100 M50 4 L96 100 M50 4 L22 100 M50 4 L78 100"/>
    ${[30, 50, 70, 88].map((y) => { const d = (y - 4) * 46 / 96; return `<path d="M${(50 - d).toFixed(1)} ${y} H${(50 + d).toFixed(1)}"/>` }).join('')}</g>
  <rect x="48" y="0" width="4" height="100" fill="#5a3520"/>
  <rect x="26" y="16" width="48" height="2.4" fill="#5a3520"/><path d="M28 18 Q50 24 72 18 L72 21 Q50 27 28 21 Z" fill="#e8e0cc"/>
</svg>`

// A paper lantern, lit or dark.
const LANTERN = (on) => `<svg viewBox="0 0 20 30" width="0.67em" height="1em" aria-hidden="true">
  ${on ? '<circle cx="10" cy="17" r="10" fill="#ffd27a" opacity="0.35"/>' : ''}
  <path d="M10 0 V6" stroke="#3f2a1c" stroke-width="1"/><rect x="6" y="5" width="8" height="2.4" rx="1" fill="#3f2a1c"/>
  <ellipse cx="10" cy="17" rx="7" ry="9" fill="${on ? '#ffb347' : '#8a7868'}"/>
  <path d="M5 13 Q10 15 15 13 M4 18 Q10 20 16 18 M5 23 Q10 25 15 23" stroke="${on ? '#e08a2a' : '#6e5e50'}" stroke-width="0.8" fill="none"/>
  <rect x="7" y="25.5" width="6" height="2.4" rx="1" fill="#3f2a1c"/>
</svg>`

// The prince's memory of the beach, in a thought cloud. truth: the little mermaid peeking from behind
// the rock. Otherwise the mis- monster has painted the scarf girl over her.
const MEMORY = (truth) => `<svg viewBox="0 0 120 92" width="1.3em" height="1em" aria-hidden="true">
  <g fill="#ffffff"><circle cx="34" cy="34" r="26"/><circle cx="66" cy="26" r="24"/><circle cx="92" cy="40" r="22"/><circle cx="60" cy="54" r="26"/><circle cx="28" cy="58" r="18"/>
    <circle cx="76" cy="80" r="5"/><circle cx="84" cy="89" r="3"/></g>
  <clipPath id="mem-clip"><rect x="16" y="16" width="88" height="56" rx="14"/></clipPath>
  <g clip-path="url(#mem-clip)">
    <rect x="16" y="16" width="88" height="30" fill="#f7d8b4"/><rect x="16" y="44" width="88" height="28" fill="#5fadb7"/>
    <path d="M40 72 C56 54 80 50 104 50 L104 72 Z" fill="#ead6a8"/>
    <path d="M66 58 L84 58" stroke="#2f4a7a" stroke-width="3.2" stroke-linecap="round"/><circle cx="87" cy="57" r="2.6" fill="#f1cfb4"/>
    <path d="M30 72 C30 58 38 52 46 52 C54 52 58 60 58 72 Z" fill="#8a8a86"/>
    ${truth
      ? '<circle cx="41" cy="50" r="5.6" fill="#f3d4be"/><path d="M35 51 C34 42 47 41 47 49 C44 45 38 45 35 51 Z" fill="#eef3f6"/><path d="M35.5 50 C34 57 34 62 31 68" stroke="#eef3f6" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="43" cy="50" r="0.9" fill="#2b1d16"/>'
      : '<g transform="translate(46 30) scale(0.42)"><path d="M18 52 L42 52 L52 116 L8 116 Z" fill="#f7f3ea"/><circle cx="30" cy="30" r="12" fill="#f1cfb4"/><path d="M17 30 C16 16 24 12 31 12 C39 12 44 18 43 28 C38 22 26 21 17 30 Z" fill="#3b2a22"/><path d="M17 46 C24 52 36 52 43 46 L44 53 C36 58 24 58 16 53 Z" fill="#f0a531"/></g>'}
  </g>
</svg>`

// The mis- monster: a sly blob in a robber's mask (it disguises things, so you get them wrong).
const MASKMON = (affix) => `<svg viewBox="0 0 100 90" width="1.11em" height="1em" aria-hidden="true">
  <path d="M84 60 C96 56 98 44 92 40" stroke="#e0a050" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M14 82 C8 46 26 14 50 14 C74 14 92 46 86 82 C80 76 74 86 68 80 C62 74 56 86 50 80 C44 74 38 86 32 80 C26 74 20 86 14 82 Z" fill="#e0a050"/>
  <path d="M18 34 C30 26 70 26 82 34 L80 44 C70 50 56 46 50 42 C44 46 30 50 20 44 Z" fill="#2b1d16"/>
  <circle cx="36" cy="38" r="5" fill="#fff"/><circle cx="64" cy="38" r="5" fill="#fff"/>
  <circle cx="37.5" cy="38.5" r="2.4" fill="#1b1030"/><circle cx="65.5" cy="38.5" r="2.4" fill="#1b1030"/>
  <path d="M36 54 Q50 64 64 54" fill="none" stroke="#5a3520" stroke-width="2.6" stroke-linecap="round"/>
  ${plate(25, 60, 50, affix)}
</svg>`

// The knife the sisters bought from the witch with their hair.
const KNIFE = `<svg viewBox="0 0 20 50" width="0.4em" height="1em" aria-hidden="true">
  <path d="M10 2 L14 30 L6 30 Z" fill="#dfe6ea" stroke="#f6fbff" stroke-width="0.8"/><path d="M10 4 L10 29" stroke="#b9c4ca" stroke-width="0.8"/>
  <rect x="3" y="30" width="14" height="3" rx="1.4" fill="#e0b84f"/><rect x="8" y="33" width="4" height="13" rx="1.6" fill="#7a4a2b"/><circle cx="10" cy="47.5" r="2.4" fill="#e0b84f"/>
</svg>`

// The sisters again, their long hair cut short: the price of the knife.
const SISTERS_SHORT = `<svg viewBox="0 0 100 40" width="2.5em" height="1em" aria-hidden="true">
  ${[[18, '#e8c66a'], [50, '#6b4a2b'], [82, '#2b2522']].map(([x, h]) => `
  <path d="M${x - 9} 40 C${x - 9} 30 ${x + 9} 30 ${x + 9} 40 Z" fill="#cdb8a4"/>
  <circle cx="${x}" cy="22" r="7" fill="#e9cdb6"/>
  <path d="M${x - 8} 24 C${x - 9} 12 ${x + 9} 12 ${x + 8} 24 L${x + 7} 26 C${x + 5} 19 ${x - 5} 19 ${x - 7} 26 Z" fill="${h}"/>
  <path d="M${x - 3} 23.5 q1.2 1 2.4 0 M${x + 1} 23.5 q1.2 1 2.4 0" stroke="#3a2a22" stroke-width="0.9" fill="none"/>
  <path d="M${x - 1.6} 27.5 q1.6 -1.2 3.2 0" stroke="#8a4b3c" stroke-width="0.9" fill="none"/>`).join('')}
  <path d="M0 38 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 12 0 q6 3 12 0 q6 -3 4 0" stroke="#7fa6c4" stroke-width="1.6" fill="none"/>
</svg>`

// The daughters of the air: see-through, floating, trailing like mist.
const AIRGIRLS = `<svg viewBox="0 0 120 80" width="1.5em" height="1em" aria-hidden="true"><g fill="#ffffff" opacity="0.55">
  ${[[22, 30], [60, 18], [98, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6"/>
  <path d="M${x - 6} ${y + 8} C${x - 8} ${y + 24} ${x - 2} ${y + 34} ${x + 6} ${y + 44} C${x + 4} ${y + 32} ${x + 10} ${y + 20} ${x + 6} ${y + 8} Z"/>
  <path d="M${x - 6} ${y + 14} Q${x - 16} ${y + 10} ${x - 18} ${y + 2} M${x + 6} ${y + 14} Q${x + 16} ${y + 10} ${x + 18} ${y + 2}" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round"/>`).join('')}
</g></svg>`

// The dictionary page with every hole filled: the tale is done.
const FULLPAGE = (() => {
  const edge = 'M4 6 L14 3 L22 6 L32 2 L44 5 L54 2 L66 5 L76 3 L77 18 L75 34 L78 52 L75 70 L78 96 L60 94 L48 97 L34 94 L20 97 L5 95 L3 76 L6 58 L3 40 L6 22 Z'
  const patch = (x, y, w, h, t, fs = 8) => `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="4" fill="#fff8e6" stroke="#e0b84f" stroke-width="1.2"/>
    <text x="${x}" y="${y + fs * 0.35}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#4a3500" font-family="${FONT}">${t}</text>`
  return `<svg viewBox="0 0 80 100" width="0.8em" height="1em" aria-hidden="true">
  <path d="${edge}" fill="#fbf4df" stroke="#d9c79a" stroke-width="1.5"/>
  <path d="M14 14 H44 M50 14 H66 M14 44 H32 M46 44 H66 M12 68 H30 M50 68 H68" stroke="#e2d3ab" stroke-width="2" stroke-linecap="round"/>
  ${patch(24, 32, 22, 16, 'ex-')}${patch(56, 32, 22, 16, '-ful')}${patch(24, 56, 22, 16, '-ive')}${patch(56, 56, 22, 16, 'mis-')}${patch(40, 81, 52, 17, '-less', 10)}
</svg>`
})()

// The princess from the next kingdom: the girl from the white house, saffron scarf and all, now in a tiara.
const PRINCESS = GIRL.replace('</svg>', '<path d="M21 19 L23 13 L26.5 17.5 L30 12 L33.5 17.5 L37 13 L39 19 Z" fill="#e0b84f"/></svg>')

// A dark cloud, with room for one star to peep out.
const CLOUD = `<svg viewBox="0 0 100 50" width="2em" height="1em" aria-hidden="true"><g fill="#3a4658">
  <circle cx="28" cy="30" r="16"/><circle cx="50" cy="22" r="20"/><circle cx="74" cy="30" r="15"/><rect x="20" y="30" width="62" height="16" rx="8"/></g></svg>`

// Sea foam on the water.
const FOAM = `<svg viewBox="0 0 60 24" width="2.5em" height="1em" aria-hidden="true">
  <path d="M2 18 q7 -10 14 -2 q7 -9 14 -1 q7 -9 14 -1 q7 -8 14 0 V24 H2 Z" fill="#f4fbff" opacity="0.9"/>
  <g fill="#ffffff"><circle cx="12" cy="8" r="2.4"/><circle cx="26" cy="5" r="1.8"/><circle cx="40" cy="7" r="2.2"/><circle cx="50" cy="10" r="1.4"/></g>
</svg>`
