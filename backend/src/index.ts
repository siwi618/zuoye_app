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
  const subject = `Coral Study：有 ${r.waiting} 个社团申请等你审批`
  const text =
    `${r.display_name}，你好：\n\nCoral Study 上有 ${r.waiting} 个创建社团的申请在等你审批，` +
    `最早的一个已经等了 ${days} 天。\n\n去审批：${link}\n\n` +
    `（只要还有申请等满 3 天，每天早上 8 点会提醒一次。）`
  const html =
    `<p>${escapeHtml(r.display_name)}，你好：</p>` +
    `<p>Coral Study 上有 <b>${r.waiting}</b> 个创建社团的申请在等你审批，最早的一个已经等了 <b>${days}</b> 天。</p>` +
    `<p><a href="${link}">去「社团管理」审批</a></p>` +
    `<p style="color:#888;font-size:13px">只要还有申请等满 3 天，每天早上 8 点会提醒一次。</p>`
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
    else if (controller.cron === MORNING_CRON) ctx.waitUntil(runCasReminder(env))
    else ctx.waitUntil(Promise.all([runModerationSweep(env), runCrownUpdate(env)]))
  },
}
