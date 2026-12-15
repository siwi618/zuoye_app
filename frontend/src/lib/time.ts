// When something happened, in words: 「12 分钟前」, 「3 hours ago」, 「昨天」.
export function ago(iso: string, lng: string): string {
  const seconds = (Date.parse(iso) - Date.now()) / 1000
  const abs = Math.abs(seconds)
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' })
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  return rtf.format(Math.round(seconds / 86400), 'day')
}

// The locale Intl should use for the app's language.
export const intlLocale = (language: string) => (language.startsWith('zh') ? 'zh-CN' : 'en')
