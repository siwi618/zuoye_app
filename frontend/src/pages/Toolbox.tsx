import { useTranslation } from 'react-i18next'
import { GUIDE_TOOL, TOOL_CATEGORIES, useGuideTool } from '@/components/toolbox/catalog'
import { GrowthScene } from '@/components/toolbox/GrowthScene'
import '@/components/toolbox/toolbox.css'

export function Toolbox() {
  const { t } = useTranslation()
  const guide = useGuideTool()

  return (
    <div className="tbx space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t('tools.title')}</h1>
        <p className="text-muted-foreground">{t('tools.subtitle')}</p>
      </header>
      <GrowthScene
        subjects={TOOL_CATEGORIES}
        held={guide.show ? GUIDE_TOOL : undefined}
        festive={guide.festive}
      />
    </div>
  )
}
