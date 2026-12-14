import { useTranslation } from 'react-i18next'

// 「你投了」 next to an option the caller chose, so it isn't marked by colour alone.
export function MineChip() {
  const { t } = useTranslation()
  return (
    <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 align-middle text-[11px] font-medium text-violet-800">
      {t('poll.youChose')}
    </span>
  )
}
