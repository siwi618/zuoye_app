import { Container } from '@cloudflare/containers'

interface Env {
  CONTAINER: DurableObjectNamespace<ZuoyebangBackend>
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
  OPENAI_API_KEY?: string
  CORS_ORIGINS: string
  ENVIRONMENT: string
  MEDIA_VIDEO_ENABLED: string
  // Resend, Sending access for studycoral.com: the CAS lead's reminder email (here) and, in the
  // container, the email to a booker whose 场地预约 the president cancels. Unset = no email.
  RESEND_API_KEY?: string
  // DeepSeek: the AI's first look at students' home-page ads (services/ad_review.py). Unset = every
  // ad waits for the student council.
  DEEPSEEK_API_KEY?: string
}

/**
 * Durable Object that owns the FastAPI container.
 *
 * NOTE: the @cloudflare/containers Container base class IGNORES options.envVars
 * passed to super(); only defaultPort/sleepAfter are applied. We must assign
 * `this.envVars` directly after super() for the env to actually reach the container.
 */
export class ZuoyebangBackend extends Container<Env> {
  override defaultPort = 8000
  override sleepAfter = '10m'

  constructor(...args: ConstructorParameters<typeof Container<Env>>) {
    super(...args)
    const [, env] = args
    this.envVars = {
      SUPABASE_URL: env.SUPABASE_URL,
      SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
      OPENAI_API_KEY: env.OPENAI_API_KEY ?? '',
      CORS_ORIGINS: env.CORS_ORIGINS,
      ENVIRONMENT: env.ENVIRONMENT,
      MEDIA_VIDEO_ENABLED: env.MEDIA_VIDEO_ENABLED,
      RESEND_API_KEY: env.RESEND_API_KEY ?? '',
      DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY ?? '',
    }
  }
}

function containerStub(env: Env) {
  return env.CONTAINER.get(env.CONTAINER.idFromName('primary'))
}

// Must match the entries in wrangler.jsonc's triggers.crons.
const WEEKLY_CRON = '0 20 * * SUN'
const DAILY_CRON = '5 16 * * *'
const MORNING_CRON = '0 0 * * *' // 08:00 Beijing

function serviceHeaders(env: Env): Record<string, string> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY
  const headers: Record<string, string> = { apikey: key }
  // Legacy JWT keys also go in Authorization; new sb_secret_ keys must not.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`
  return headers
}

/**
 * Delete literature tags no analysis uses any more (see migration 0019). Runs in the
 * database, so the container isn't woken.
 */
async function runTagCleanup(env: Env): Promise<void> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/lit_delete_unused_tags`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('tag clean-up failed', res.status, await res.text())
    return
  }
  console.log('tag clean-up: deleted', await res.text())
}

/**
 * Settle last month's 「月度冠军」 if it isn't yet (see migration 0030). Runs in the database;
 * daily, so a missed run catches up the next day, and settling twice changes nothing.
 */
async function runChampionSettle(env: Env): Promise<void> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/settle_month_champion`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('month champion settle failed', res.status, await res.text())
    return
  }
  console.log('month champion:', await res.text())
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * Email the CAS lead when a club application has waited 3 days or more (see migration 0036), at
 * most once a day. The database picks the lead and marks the day as sent; nothing is asked of it
 * while RESEND_API_KEY is unset, so the day isn't spent without an email.
 */
async function runCasReminder(env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) return
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/cas_take_reminder`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('cas reminder failed', res.status, await res.text())
    return
  }
  const rows = (await res.json()) as {
    email: string
    display_name: string
    waiting: number
    oldest: string
  }[]
  const r = rows[0]
  if (!r?.email) return
  const days = Math.floor((Date.now() - Date.parse(r.oldest)) / 86_400_000)
  const link = 'https://studycoral.com/cas?tab=manage'
  const apps = r.waiting === 1 ? '1 club application is' : `${r.waiting} club applications are`
  const subject = `Coral Study: ${apps} waiting for your approval`
  const text =
    `Hi ${r.display_name},\n\n${apps} waiting for your approval on Coral Study; ` +
    `the oldest has waited ${days} days.\n\nReview them: ${link}\n\n` +
    `(While any application has waited 3 days or more, this reminder comes every morning at 8:00.)`
  const html =
    `<p>Hi ${escapeHtml(r.display_name)},</p>` +
    `<p><b>${apps}</b> waiting for your approval on Coral Study; the oldest has waited <b>${days}</b> days.</p>` +
    `<p><a href="${link}">Review them in Club management</a></p>` +
    `<p style="color:#888;font-size:13px">While any application has waited 3 days or more, this reminder comes every morning at 8:00.</p>`
  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Coral Study <noreply@studycoral.com>',
      to: [r.email],
      subject,
      text,
      html,
    }),
  })
  if (!sent.ok) console.error('cas reminder email failed', sent.status, await sent.text())
  else console.log('cas reminder sent, waiting', r.waiting)
}

/**
 * Email the president and vice when a home-page ad has waited a day for review, or 3 reports hid
 * one (migration 0044). Each ad is emailed about once: the database marks it as it answers.
 */
async function runAdReminders(env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) return
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/home_ads_take_reminders`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('ad reminders failed', res.status, await res.text())
    return
  }
  const rows = (await res.json()) as { email: string; display_name: string; waiting: number }[]
  const link = 'https://studycoral.com/council?tab=ads'
  for (const r of rows) {
    const ads = r.waiting === 1 ? '1 home-page ad needs' : `${r.waiting} home-page ads need`
    const subject = `Coral Study: ${ads} your review`
    const text =
      `Hi ${r.display_name},\n\n${ads} your review on Coral Study (waiting a day, or hidden ` +
      `after 3 reports). Nothing goes up until you or the vice president look.\n\nReview: ${link}`
    const html =
      `<p>Hi ${escapeHtml(r.display_name)},</p>` +
      `<p><b>${ads}</b> your review on Coral Study (waiting a day, or hidden after 3 reports). ` +
      `Nothing goes up until you or the vice president look.</p>` +
      `<p><a href="${link}">Review them in Student council › Home-page ads</a></p>`
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Coral Study <noreply@studycoral.com>', to: [r.email], subject, text, html }),
    })
    if (!sent.ok) console.error('ad reminder email failed', sent.status, await sent.text())
  }
  if (rows.length) console.log('ad reminders sent', rows.length)
}

// English names of the rooms, as on the site.
const ROOM_NAMES: Record<string, string> = {
  large: 'Big Meeting Room',
  small: 'Small Meeting Room',
  dance: 'Dance Studio',
}
// Whose meeting it is (migration 0040); bookings made before have none.
const DEPARTMENT_NAMES: Record<string, string> = { ib: 'IB', alevel: 'A-Level', sifls: 'SIFLS' }

const BJ_DAY = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', weekday: 'long', day: 'numeric', month: 'long',
})
const BJ_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const BJ_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }) // 2026-12-18

/** "today", "tomorrow" or "on Friday 18 December", in Beijing time. */
function dayWord(at: Date, now: Date): string {
  const d = BJ_DATE.format(at)
  if (d === BJ_DATE.format(now)) return 'today'
  if (d === BJ_DATE.format(new Date(now.getTime() + 86_400_000))) return 'tomorrow'
  return `on ${BJ_DAY.format(at)}`
}

/** "about 45 minutes" or "about 5 hours", rounded the way a person would say it. */
function timeLeft(at: Date, now: Date): string {
  const min = Math.max(0, (at.getTime() - now.getTime()) / 60_000)
  if (min < 90) return `about ${Math.max(5, Math.round(min / 5) * 5)} minutes`
  return `about ${Math.round(min / 60)} hours`
}

/**
 * Remind the members of room bookings 24 hours, 5 hours and 1 hour before (see migration 0038).
 * The database picks what is due and marks it sent; nothing is asked of it while RESEND_API_KEY
 * is unset, so no reminder is spent without an email. Sent as one Resend batch (up to 100).
 */
async function runBookingReminders(env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) return
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/booking_take_reminders`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('booking reminders failed', res.status, await res.text())
    return
  }
  const rows = (await res.json()) as {
    email: string
    display_name: string
    booker_name: string
    title: string
    room: string
    starts_at: string
    ends_at: string
    department: string | null
  }[]
  if (rows.length === 0) return
  const now = new Date()
  const link = 'https://studycoral.com/booking'
  const emails = rows.map((r) => {
    const start = new Date(r.starts_at)
    const end = new Date(r.ends_at)
    const room = ROOM_NAMES[r.room] ?? r.room
    const when = `${BJ_DAY.format(start)}, ${BJ_TIME.format(start)}–${BJ_TIME.format(end)}`
    const day = dayWord(start, now)
    const left = timeLeft(start, now)
    const dept = r.department ? DEPARTMENT_NAMES[r.department] : undefined
    const meeting = dept ? `the ${dept} meeting` : 'the meeting'
    const footer =
      `You're getting this because ${r.booker_name} added you to this booking on Coral Study. ` +
      `Reminders go out 24 hours, 5 hours and 1 hour before.`
    return {
      from: 'Coral Study <noreply@studycoral.com>',
      to: [r.email],
      subject: `Reminder: ${dept ? `${dept} ` : ''}"${r.title}" ${day} at ${BJ_TIME.format(start)}, ${room}`,
      text:
        `Hi ${r.display_name},\n\n${r.booker_name} invited you to ${meeting} "${r.title}". ` +
        `Please remember to arrive at the ${room} on time:\n\n${when} (Beijing time)\n` +
        `It starts in ${left}.\n\nSee the bookings: ${link}\n\n${footer}`,
      html:
        `<p>Hi ${escapeHtml(r.display_name)},</p>` +
        `<p>${escapeHtml(r.booker_name)} invited you to ${meeting} <b>“${escapeHtml(r.title)}”</b>. ` +
        `Please remember to arrive at the <b>${room}</b> on time:</p>` +
        `<p style="font-size:16px"><b>${when}</b> (Beijing time)<br>It starts in ${left}.</p>` +
        `<p><a href="${link}">See the bookings</a></p>` +
        `<p style="color:#888;font-size:13px">${escapeHtml(footer)}</p>`,
    }
  })
  for (let i = 0; i < emails.length; i += 100) {
    const sent = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(emails.slice(i, i + 100)),
    })
    if (!sent.ok) console.error('booking reminder emails failed', sent.status, await sent.text())
  }
  console.log('booking reminders sent', emails.length)
}

/**
 * 意见箱 (migration 0041): at 8:00 each site maintainer gets one email if anything came in over
 * the last day — how many, and how many are still new. Nothing on a quiet day.
 */
async function runSuggestionDigest(env: Env): Promise<void> {
  if (!env.RESEND_API_KEY) return
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/suggestions_digest`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) {
    console.error('suggestion digest failed', res.status, await res.text())
    return
  }
  const rows = (await res.json()) as { email: string; display_name: string; came: number; waiting: number }[]
  if (rows.length === 0) return
  const link = 'https://studycoral.com/suggestions'
  const emails = rows.map((r) => {
    const came = r.came === 1 ? '1 new piece of feedback' : `${r.came} new pieces of feedback`
    const waiting = r.waiting === 1 ? '1 is' : `${r.waiting} are`
    const text =
      `Hi ${r.display_name},\n\nCoral Study got ${came} in the last day; ${waiting} still marked new.\n\n` +
      `Read and answer them: ${link}\n\n` +
      `You're getting this because you look after the site's feedback box. One email a day at most, only when something came in.`
    return {
      from: 'Coral Study <noreply@studycoral.com>',
      to: [r.email],
      subject: `Coral Study feedback: ${came}`,
      text,
      html:
        `<p>Hi ${escapeHtml(r.display_name)},</p>` +
        `<p>Coral Study got <b>${came}</b> in the last day; ${waiting} still marked new.</p>` +
        `<p><a href="${link}">Read and answer them</a></p>` +
        `<p style="color:#888;font-size:13px">You're getting this because you look after the site's feedback box. ` +
        `One email a day at most, only when something came in.</p>`,
    }
  })
  const sent = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(emails),
  })
  if (!sent.ok) console.error('suggestion digest emails failed', sent.status, await sent.text())
  else console.log('suggestion digest sent', emails.length)
}

/**
 * Move 「史上最强」 to whoever is first on the all-time leaderboard (see migration 0031), and
 * 「现代最强」 to whoever has won 「月度冠军」 the most (see migration 0032), and end a student
 * council term whose year is up (see migration 0034). Runs in the database; does nothing when the
 * holders haven't changed.
 */
async function runCrownUpdate(env: Env): Promise<void> {
  await Promise.all(
    ['update_all_time_top', 'update_modern_top', 'council_expire'].map(async (fn) => {
      const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { ...serviceHeaders(env), 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) console.error(`crown update ${fn} failed`, res.status, await res.text())
    }),
  )
}

/**
 * Re-moderate rows saved while OpenAI was unreachable (moderated = false).
 * Checks the queue first so an empty queue doesn't wake the container.
 */
async function runModerationSweep(env: Env): Promise<void> {
  const headers = serviceHeaders(env)
  const queue = await fetch(`${env.SUPABASE_URL}/rest/v1/moderation_queue?select=id&limit=1`, {
    headers,
  })
  if (!queue.ok) {
    console.error('moderation queue check failed', queue.status, await queue.text())
    return
  }
  const pending = (await queue.json()) as unknown[]
  if (pending.length === 0) return

  const res = await containerStub(env).fetch('http://container/internal/moderation/sweep', {
    method: 'POST',
  })
  console.log('moderation sweep', res.status, await res.text())
}

/**
 * Worker entry point — route every request to the singleton container.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Internal endpoints are only reachable from the cron below.
    if (new URL(request.url).pathname.startsWith('/internal/')) {
      return new Response('Not found', { status: 404 })
    }
    return containerStub(env).fetch(request)
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === WEEKLY_CRON) ctx.waitUntil(runTagCleanup(env))
    else if (controller.cron === DAILY_CRON) ctx.waitUntil(runChampionSettle(env))
    else if (controller.cron === MORNING_CRON) {
      ctx.waitUntil(Promise.all([runCasReminder(env), runSuggestionDigest(env)]))
    }
    else {
      ctx.waitUntil(
        Promise.all([
          runModerationSweep(env),
          runCrownUpdate(env),
          runBookingReminders(env),
          runAdReminders(env),
        ]),
      )
    }
  },
}
