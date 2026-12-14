import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { Toaster } from '@/components/ui/sonner'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/AppLayout'
import { SuggestBox } from '@/components/SuggestBox'
import { SignIn } from '@/pages/SignIn'
import { SignUp } from '@/pages/SignUp'
import { ForgotPassword } from '@/pages/ForgotPassword'
import { ResetPassword } from '@/pages/ResetPassword'
import { Connect } from '@/pages/Connect'
import { Dashboard } from '@/pages/Dashboard'
import { Plaza } from '@/pages/Plaza'
import { NewPoll } from '@/pages/NewPoll'
import { NewRequest } from '@/pages/NewRequest'
import { RequestDetail } from '@/pages/RequestDetail'
import { Profile } from '@/pages/Profile'
import { Badges } from '@/pages/Badges'
import { Leaderboard } from '@/pages/Leaderboard'
import { Mine } from '@/pages/Mine'
import { NewPost } from '@/pages/NewPost'
import { PostDetail } from '@/pages/PostDetail'
import { CoralWait } from '@/components/CoralWait'
import { ToolShell } from '@/components/tools/ToolShell'

// The toolbox and its tools are big and only some visitors open them: their code downloads when
// one is first opened, not with every page of the site.
const Toolbox = lazy(() => import('@/pages/Toolbox').then((m) => ({ default: m.Toolbox })))
const Ammeter = lazy(() => import('@/pages/tools/Ammeter').then((m) => ({ default: m.Ammeter })))
const Thermometer = lazy(() =>
  import('@/pages/tools/Thermometer').then((m) => ({ default: m.Thermometer })),
)
const Literature = lazy(() =>
  import('@/pages/tools/Literature').then((m) => ({ default: m.Literature })),
)
const LiteratureDevice = lazy(() =>
  import('@/pages/tools/LiteratureDevice').then((m) => ({ default: m.LiteratureDevice })),
)
const BookingHome = lazy(() =>
  import('@/pages/tools/Booking').then((m) => ({ default: m.BookingHome })),
)
const BookingRoom = lazy(() =>
  import('@/pages/tools/BookingRoom').then((m) => ({ default: m.BookingRoom })),
)
const Cas = lazy(() => import('@/pages/Cas').then((m) => ({ default: m.Cas })))
const CasApply = lazy(() => import('@/pages/CasApply').then((m) => ({ default: m.CasApply })))
const Council = lazy(() => import('@/pages/Council').then((m) => ({ default: m.Council })))
const Suggestions = lazy(() =>
  import('@/pages/Suggestions').then((m) => ({ default: m.Suggestions })),
)
const Guide = lazy(() => import('@/pages/tools/Guide').then((m) => ({ default: m.Guide })))
const GuideEvent = lazy(() =>
  import('@/pages/tools/GuideEvent').then((m) => ({ default: m.GuideEvent })),
)
const RootReef = lazy(() =>
  import('@/pages/tools/RootReef').then((m) => ({ default: m.RootReef })),
)
const LiteratureWork = lazy(() =>
  import('@/pages/tools/LiteratureWork').then((m) => ({ default: m.LiteratureWork })),
)

// While a page's code is on its way the header stays and this shows below it.
const later = (page: ReactNode) => (
  <Suspense fallback={<div className="py-16 text-center"><CoralWait /></div>}>
    {page}
  </Suspense>
)

// 我的请求 and 我的接单 became one page (/mine) in 2026-12; old links, with their ?tab=history,
// still land on the right tab.
function ToMine({ tasks }: { tasks?: boolean }) {
  const [params] = useSearchParams()
  const next = new URLSearchParams()
  if (tasks) next.set('tab', 'tasks')
  if (params.get('tab') === 'history') next.set('list', 'history')
  const q = next.toString()
  return <Navigate to={q ? `/mine?${q}` : '/mine'} replace />
}

// 浏览请求 and 讨论区 became the tabs of 请求广场; their old addresses open the matching tab and
// keep a preselected status (/requests?status=completed).
function ToPlaza({ type }: { type: 'request' | 'discussion' }) {
  const [params] = useSearchParams()
  const next = new URLSearchParams({ type })
  const status = params.get('status')
  if (status) next.set('status', status)
  return <Navigate to={`/plaza?${next}`} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        <Route element={<ProtectedRoute />}>
          {/* Sign in to a partner page (play.studycoral.com) with this account. */}
          <Route path="/connect" element={<Connect />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/plaza" element={<Plaza />} />
            <Route path="/requests" element={<ToPlaza type="request" />} />
            <Route path="/requests/new" element={<NewRequest />} />
            <Route path="/requests/:id" element={<RequestDetail />} />
            <Route path="/mine" element={<Mine />} />
            <Route path="/my-tasks" element={<ToMine tasks />} />
            <Route path="/my-requests" element={<ToMine />} />
            {/* The old global history page now lives in My Tasks. */}
            <Route path="/history" element={<Navigate to="/mine?tab=tasks&list=history" replace />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/badges" element={<Badges />} />
            <Route path="/forum" element={<ToPlaza type="discussion" />} />
            <Route path="/forum/new" element={<NewPost />} />
            <Route path="/polls/new" element={<NewPoll />} />
            <Route path="/forum/:id" element={<PostDetail />} />
            <Route path="/tools" element={later(<Toolbox />)} />
            <Route element={<ToolShell />}>
              <Route path="/tools/ammeter" element={later(<Ammeter />)} />
            </Route>
            {/* Outside ToolShell: its settings (auto-zero) only apply to the ammeter. */}
            <Route path="/tools/thermometer" element={later(<Thermometer />)} />
            <Route path="/tools/literature" element={later(<Literature />)} />
            <Route path="/tools/literature/works/:key" element={later(<LiteratureWork />)} />
            <Route path="/tools/literature/devices/:name" element={later(<LiteratureDevice />)} />
            <Route path="/tools/rootreef" element={later(<RootReef />)} />
            <Route path="/tools/guide" element={later(<Guide />)} />
            <Route path="/tools/guide/:id" element={later(<GuideEvent />)} />
            <Route path="/tools/booking" element={later(<BookingHome />)} />
            <Route path="/tools/booking/:room" element={later(<BookingRoom />)} />
            {/* The short link teachers pass round: studycoral.com/booking */}
            <Route path="/booking" element={<Navigate to="/tools/booking" replace />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/cas" element={later(<Cas />)} />
            <Route path="/cas/clubs/new" element={later(<CasApply />)} />
            <Route path="/council" element={later(<Council />)} />
            <Route path="/suggestions" element={later(<Suggestions />)} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* 意见箱: on every page, signed in or not (not on /connect, a partner's sign-in). */}
      <SuggestBoxOutsideConnect />
      <Toaster richColors position="top-center" />
    </BrowserRouter>
  )
}

function SuggestBoxOutsideConnect() {
  const { pathname } = useLocation()
  return pathname === '/connect' ? null : <SuggestBox />
}
