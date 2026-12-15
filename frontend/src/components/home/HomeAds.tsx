import { useQuery } from '@tanstack/react-query'
import { HOME_ADS_KEY, listHomeAds } from '@/api/ads'
import { AdBanner } from '@/components/ads/AdBanner'

// 主页广告位: nothing at all when there is nothing to show (and when the backend can't be reached —
// an ad is never worth an error on the home page).
export function HomeAds() {
  const ads = useQuery({ queryKey: HOME_ADS_KEY, queryFn: listHomeAds, staleTime: 5 * 60_000 })
  if (!ads.data?.length) return null
  return <AdBanner ads={ads.data} />
}
