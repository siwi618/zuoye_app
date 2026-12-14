import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavHoverMenu } from '@/components/NavHoverMenu'
import { GUIDE_TOOL, TOOL_CATEGORIES, useGuideTool } from '@/components/toolbox/catalog'
import type { Tool } from '@/components/toolbox/types'

// Hover 工具瑚 in the desktop top bar and every tool drops down under it, grouped by subject, so a
// tool is one click away from any page. The 工具瑚 link itself still opens the coral.
export function ToolsNavMenu({ children }: { children: (open: boolean) => ReactNode }) {
  const { t } = useTranslation()
  // 活动指南 depends on the council and today's events: only ask once the menu has been opened.
  const [wanted, setWanted] = useState(false)
  const guide = useGuideTool(wanted)

  const groups: { key: string; tools: Tool[] }[] = [
    ...TOOL_CATEGORIES.map((c) => ({
      key: c.key,
      tools: c.tools.filter((x) => x.status === 'live'),
    })),
    ...(guide.show ? [{ key: 'council', tools: [GUIDE_TOOL] }] : []),
  ].filter((g) => g.tools.length > 0)

  return (
    <NavHoverMenu
      label={t('nav.tools')}
      onOpen={() => setWanted(true)}
      panel={
        <div className="grid auto-cols-[12rem] grid-flow-col gap-1 xl:auto-cols-[13.5rem]">
          {groups.map((g) => (
            <section key={g.key} className="space-y-1">
              <h3 className="px-2.5 pt-1 pb-1.5 text-xs font-semibold text-muted-foreground">
                {t(`tools.categories.${g.key}`)}
              </h3>
              {g.tools.map((tool) => (
                <Link
                  key={tool.key}
                  to={tool.to!}
                  className="flex items-start gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none"
                >
                  <img src={tool.icon} alt="" className="mt-0.5 size-9 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {t(`tools.items.${tool.key}`)}
                    </span>
                    <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                      {t(`tools.blurbs.${tool.key}`)}
                    </span>
                  </span>
                </Link>
              ))}
            </section>
          ))}
        </div>
      }
    >
      {children}
    </NavHoverMenu>
  )
}
