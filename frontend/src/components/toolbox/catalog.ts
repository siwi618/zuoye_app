import { beijingToday, useCouncil, useGuideEvents } from '@/api/guide'
import type { Subject, Tool } from '@/components/toolbox/types'

// The one list of tools, shared by the coral on 工具瑚 and the menu under 工具瑚 in the top bar:
// add a tool here and it shows up in both. Icons live in public/tools, names in i18n
// `tools.items.<key>`, one-line descriptions in `tools.blurbs.<key>`, section titles in
// `tools.categories.<key>`. Each tool becomes a branch tip on the coral; a subject with no tools
// keeps a bare branch.
export const TOOL_CATEGORIES: Subject[] = [
  {
    key: 'science',
    tools: [
      { key: 'ammeter', status: 'live', icon: '/tools/ammeter.svg', to: '/tools/ammeter' },
      {
        key: 'thermometer',
        status: 'live',
        icon: '/tools/thermometer.svg',
        to: '/tools/thermometer',
      },
    ],
  },
  {
    key: 'humanities',
    tools: [
      { key: 'literature', status: 'live', icon: '/tools/literature.svg', to: '/tools/literature' },
      { key: 'rootreef', status: 'live', icon: '/tools/rootreef.svg', to: '/tools/rootreef' },
    ],
  },
  {
    key: 'campus',
    tools: [{ key: 'booking', status: 'live', icon: '/tools/booking.svg', to: '/tools/booking' }],
  },
]

// 「活动指南」 isn't one of the coral's own tools: it comes and goes with the student council's
// events, so an octopus hiding in a rock on the seabed holds it out on a tentacle. Shown only to
// the council, and to everyone on days an event is open; on those days it dresses up for the party.
export const GUIDE_TOOL: Tool = {
  key: 'guide',
  status: 'live',
  icon: '/tools/guide.svg',
  to: '/tools/guide',
}

// Whether 活动指南 shows (to the council, or to everyone while an event is open) and whether an
// event is open today. `enabled` lets the top bar wait until its menu is first opened.
export function useGuideTool(enabled = true) {
  const council = useCouncil(enabled)
  const open = useGuideEvents(enabled)
  const show = !!council.data?.role || (open.data?.length ?? 0) > 0
  // The council's list has every event; anyone else only gets the ones open today.
  const today = beijingToday()
  const festive = (open.data ?? []).some(
    (e) => !!e.open_from && !!e.open_to && e.open_from <= today && today <= e.open_to,
  )
  return { show, festive }
}
