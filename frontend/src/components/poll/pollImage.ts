import type { TFunction } from 'i18next'
import type { PostRead, PollRead } from '@/api/forum'
import { byVotes, closedAt, formatDeadline, pieSlices, share } from '@/lib/poll'

// 「生成统计图」: draws the results as a PNG to share in a group chat — the question, a bar or pie
// chart, how many voted, when it closes or closed, and the Coral Study mark. No voter names: the
// picture leaves the site.

const W = 1080
const PAD = 72
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif'
const INK = '#0f172a'
const MUTED = '#64748b'
const TRACK = '#ede9fe'
const BAR = '#7c3aed'
const BRAND = '#008774'

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const lines: string[] = []
  let line = ''
  // Character by character, so Chinese (no spaces) wraps too.
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > width && line) {
      lines.push(line)
      line = ch.trimStart()
      if (lines.length === maxLines) break
    } else {
      line += ch
    }
  }
  if (lines.length < maxLines && line) lines.push(line)
  else if (lines.length === maxLines && line) lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…'
  return lines
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = '/favicon.svg'
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2))
  ctx.fill()
}

export async function drawPollImage(
  post: PostRead,
  poll: PollRead,
  view: 'bar' | 'pie',
  t: TFunction,
  lang: string,
): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const logo = await loadLogo()

  // Measure first, then size the canvas and draw.
  ctx.font = `bold 46px ${FONT}`
  const titleLines = wrap(ctx, post.title, W - PAD * 2, 3)
  const options = byVotes(poll.options)
  const slices = view === 'pie' ? pieSlices(poll, t('poll.others')) : []
  const ROW = 92
  const PIE = 360
  const chartH = view === 'pie' ? Math.max(PIE, slices.length * 56) : options.length * ROW
  // Room under the chart for the multiple-choice note, then the site's address.
  const H = PAD + 64 + 48 + titleLines.length * 60 + 24 + 40 + 48 + chartH + (poll.multi ? 56 : 16) + 40 + PAD

  canvas.width = W
  canvas.height = H
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  // Header: mark and name, and what this is.
  let y = PAD
  if (logo) ctx.drawImage(logo, PAD, y, 56, 56)
  ctx.fillStyle = INK
  ctx.font = `600 32px ${FONT}`
  ctx.fillText('Coral', PAD + 72, y + 40)
  const coralW = ctx.measureText('Coral ').width
  ctx.fillStyle = BRAND
  ctx.fillText('Study', PAD + 72 + coralW, y + 40)
  ctx.fillStyle = '#6d28d9'
  ctx.font = `600 26px ${FONT}`
  const kind = `${t('plaza.kind.poll')} · ${poll.multi ? t('poll.multi') : t('poll.single')}`
  ctx.textAlign = 'right'
  ctx.fillText(kind, W - PAD, y + 38)
  ctx.textAlign = 'left'
  y += 64 + 48

  // The question.
  ctx.fillStyle = INK
  ctx.font = `bold 46px ${FONT}`
  for (const line of titleLines) {
    y += 52
    ctx.fillText(line, PAD, y)
    y += 8
  }
  y += 24

  // Voters and deadline.
  ctx.fillStyle = MUTED
  ctx.font = `28px ${FONT}`
  const when = formatDeadline(closedAt(poll), lang)
  const meta = [
    t('poll.chartVoters', { count: poll.voter_count }),
    poll.closed ? `${t('poll.closed')} · ${when}` : t('poll.closesAt', { time: when }),
  ].join('  ·  ')
  ctx.fillText(meta, PAD, y + 28)
  y += 40 + 48

  if (view === 'pie') {
    const total = slices.reduce((s, x) => s + x.votes, 0) || 1
    const cx = PAD + PIE / 2
    const cy = y + PIE / 2
    let a = -Math.PI / 2
    for (const s of slices) {
      const sweep = (s.votes / total) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, PIE / 2, a, a + sweep)
      ctx.closePath()
      ctx.fillStyle = s.color
      ctx.fill()
      // A white gap between slices.
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 4
      ctx.stroke()
      a += sweep
    }
    ctx.beginPath()
    ctx.arc(cx, cy, PIE / 2 - 96, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    // Legend, every slice named.
    const lx = PAD + PIE + 56
    const lw = W - PAD - lx
    slices.forEach((s, i) => {
      const ly = y + 24 + i * 56
      ctx.fillStyle = s.color
      roundRect(ctx, lx, ly - 18, 22, 22, 5)
      ctx.fillStyle = INK
      ctx.font = `28px ${FONT}`
      const pct = `${Math.round((s.votes / total) * 100)}%`
      ctx.textAlign = 'right'
      ctx.fillText(pct, W - PAD, ly + 2)
      const pctW = ctx.measureText(pct).width + 20
      ctx.textAlign = 'left'
      ctx.fillText(wrap(ctx, s.label, lw - 40 - pctW, 1)[0] ?? '', lx + 38, ly + 2)
    })
  } else {
    for (const o of options) {
      const pct = share(o, poll)
      ctx.fillStyle = INK
      ctx.font = `30px ${FONT}`
      const right = `${t('poll.votes', { count: o.vote_count ?? 0 })} · ${pct}%`
      ctx.textAlign = 'right'
      ctx.fillStyle = MUTED
      ctx.fillText(right, W - PAD, y + 32)
      const rightW = ctx.measureText(right).width + 24
      ctx.textAlign = 'left'
      ctx.fillStyle = INK
      ctx.fillText(wrap(ctx, o.label, W - PAD * 2 - rightW, 1)[0] ?? '', PAD, y + 32)
      ctx.fillStyle = TRACK
      roundRect(ctx, PAD, y + 50, W - PAD * 2, 18, 9)
      if (pct > 0) {
        ctx.fillStyle = BAR
        roundRect(ctx, PAD, y + 50, Math.max(18, ((W - PAD * 2) * pct) / 100), 18, 9)
      }
      y += ROW
    }
    y -= options.length * ROW
  }
  if (poll.multi) {
    ctx.fillStyle = MUTED
    ctx.font = `22px ${FONT}`
    ctx.fillText(wrap(ctx, t('poll.multiNote'), W - PAD * 2, 1)[0] ?? '', PAD, y + chartH + 40)
  }
  ctx.fillStyle = MUTED
  ctx.font = `24px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText('studycoral.com', W - PAD, H - PAD + 16)
  ctx.textAlign = 'left'

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export async function downloadPollImage(
  post: PostRead,
  poll: PollRead,
  view: 'bar' | 'pie',
  t: TFunction,
  lang: string,
): Promise<boolean> {
  const blob = await drawPollImage(post, poll, view, t, lang)
  if (!blob) return false
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Coral Study 投票 - ${post.title.slice(0, 30).replace(/[\\/:*?"<>|]/g, '')}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
