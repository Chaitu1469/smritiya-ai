import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { fetchCapabilities, fetchSettingsState } from './lib/api'
import type { CapabilitiesStatus } from './types'
import { Header } from './components/Header'
import { BrandMark } from './components/archive/BrandMark'
import { HomePage } from './pages/HomePage'

const VoiceLibraryPage = lazy(() =>
  import('./pages/VoiceLibraryPage').then((m) => ({ default: m.VoiceLibraryPage })),
)
const CreateCompanionPage = lazy(() =>
  import('./pages/CreateCompanionPage').then((m) => ({ default: m.CreateCompanionPage })),
)
const CompanionDetailPage = lazy(() =>
  import('./pages/CompanionDetailPage').then((m) => ({ default: m.CompanionDetailPage })),
)
const CallHubPage = lazy(() =>
  import('./pages/CallHubPage').then((m) => ({ default: m.CallHubPage })),
)
const LiveCallPage = lazy(() =>
  import('./pages/LiveCallPage').then((m) => ({ default: m.LiveCallPage })),
)
const ConversationsPage = lazy(() =>
  import('./pages/ConversationsPage').then((m) => ({ default: m.ConversationsPage })),
)
const TimelinePage = lazy(() =>
  import('./pages/TimelinePage').then((m) => ({ default: m.TimelinePage })),
)
const FamilyHubPage = lazy(() =>
  import('./pages/FamilyHubPage').then((m) => ({ default: m.FamilyHubPage })),
)
const LegacyPage = lazy(() =>
  import('./pages/LegacyPage').then((m) => ({ default: m.LegacyPage })),
)
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const RecorderPage = lazy(() =>
  import('./pages/RecorderPage').then((m) => ({ default: m.RecorderPage })),
)
const MemoryDetailPage = lazy(() =>
  import('./pages/MemoryDetailPage').then((m) => ({ default: m.MemoryDetailPage })),
)
const VoiceBridgePage = lazy(() =>
  import('./pages/VoiceBridgePage').then((m) => ({ default: m.VoiceBridgePage })),
)
const VaultPage = lazy(() =>
  import('./pages/VaultPage').then((m) => ({ default: m.VaultPage })),
)
const CallCompanionPage = lazy(() =>
  import('./pages/CallCompanionPage').then((m) => ({ default: m.CallCompanionPage })),
)
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
)
const DocumentsPage = lazy(() =>
  import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })),
)

function RouteLoadingFallback() {
  return (
    <div className="archive-wide py-14" role="status" aria-label="Loading page">
      <div className="skeleton-stone h-9 w-56 rounded-full" />
      <div className="mt-4 skeleton-stone h-44 w-full rounded-[1.5rem]" />
    </div>
  )
}

function PageTitleUpdater() {
  const { pathname } = useLocation()
  useEffect(() => {
    const map: Array<[string, string]> = [
      ['/companions/new', 'Add a family member'],
      ['/companions/', 'Family profile'],
      ['/companions', 'Family'],
      ['/call/', 'Talk to family'],
      ['/call-companion', 'Call prompts'],
      ['/call', 'Talk to family'],
      ['/vault', 'Memories'],
      ['/timeline', 'Family timeline'],
      ['/family', 'Family connections'],
      ['/conversations', 'Conversations'],
      ['/legacy', 'Saved messages'],
      ['/privacy', 'Privacy & consent'],
      ['/settings', 'Settings'],
      ['/record', 'Add a memory'],
      ['/documents', 'Family letters'],
      ['/memories/', 'Memory'],
      ['/voice-bridge/', 'Translate memory'],
    ]
    const match = map.find(([prefix]) => pathname.startsWith(prefix))
    document.title = match
      ? `${match[1]} — Smritiya AI`
      : 'Smritiya AI — Every Voice Holds a Memory'
  }, [pathname])
  return null
}

export function applyAccessibilityPrefs(prefs: { larger_text?: boolean; simplified_mode?: boolean }) {
  const root = document.documentElement
  if (prefs.larger_text) root.dataset.textSize = 'large'
  else delete root.dataset.textSize
  if (prefs.simplified_mode) root.dataset.simplified = 'true'
  else delete root.dataset.simplified
}

function AppFooter() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/call/')) return null

  return (
    <footer className="band-forest mt-auto pb-24 pt-12 md:pb-12">
      <div className="archive-hero">
        <div className="flex flex-col justify-between gap-8 border-b border-[#F6F5F0]/15 pb-8 sm:flex-row sm:items-end">
          <div className="max-w-sm space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <BrandMark size={32} inverted />
              <span className="font-editorial text-2xl tracking-tight text-[#FFFFFF]">
                Smritiya AI
              </span>
            </Link>
            <p className="font-sans text-sm leading-relaxed text-[#B7C3A9]">
              Every Voice Holds a Memory. A quiet, private place to keep family stories and familiar voices close.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#F6F5F0]/85">
            <Link to="/" className="transition hover:text-[#F3DCD0]">Home</Link>
            <Link to="/companions" className="transition hover:text-[#F3DCD0]">Family</Link>
            <Link to="/vault" className="transition hover:text-[#F3DCD0]">Memories</Link>
            <Link to="/settings" className="transition hover:text-[#F3DCD0]">Settings</Link>
            <Link to="/privacy" className="transition hover:text-[#F3DCD0]">Privacy</Link>
          </nav>
        </div>
        <div className="flex flex-col items-start justify-between gap-2 pt-5 text-xs text-[#B7C3A9]/80 sm:flex-row sm:items-center">
          <p>Private family space · Voice permission required before saving a voice.</p>
          <p>AI companions reflect saved memories only and never replace a real loved one.</p>
        </div>
      </div>
    </footer>
  )
}

export function App() {
  const [capabilities, setCapabilities] = useState<CapabilitiesStatus | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchCapabilities()
      .then((data) => {
        if (!controller.signal.aborted) setCapabilities(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setCapabilities(null)
      })
    fetchSettingsState()
      .then((st) => {
        if (!controller.signal.aborted && st?.preferences) {
          applyAccessibilityPrefs({
            larger_text: Boolean(st.preferences.larger_text),
            simplified_mode: Boolean(st.preferences.simplified_mode),
          })
        }
      })
      .catch(() => {})
    return () => {
      controller.abort()
    }
  }, [])

  return (
    <BrowserRouter>
      <PageTitleUpdater />
      <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F6F5F0] text-[#28332B]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-[#304A39] focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[#FFFFFF]"
        >
          Skip to main content
        </a>
        <Header capabilities={capabilities} />
        <main id="main-content" className="page-enter w-full flex-1" tabIndex={-1}>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage capabilities={capabilities} />} />
              <Route path="/companions" element={<VoiceLibraryPage />} />
              <Route path="/companions/new" element={<CreateCompanionPage />} />
              <Route path="/companions/:id" element={<CompanionDetailPage />} />
              <Route path="/call" element={<CallHubPage capabilities={capabilities} />} />
              <Route path="/call/:companionId" element={<LiveCallPage />} />
              <Route path="/conversations" element={<ConversationsPage />} />
              <Route path="/timeline" element={<TimelinePage />} />
              <Route path="/family" element={<FamilyHubPage />} />
              <Route path="/legacy" element={<LegacyPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/record" element={<RecorderPage capabilities={capabilities} />} />
              <Route path="/documents" element={<DocumentsPage />} />
              <Route path="/memories/:id" element={<MemoryDetailPage />} />
              <Route path="/voice-bridge/:id" element={<VoiceBridgePage />} />
              <Route path="/vault" element={<VaultPage />} />
              <Route path="/call-companion" element={<CallCompanionPage />} />
              <Route path="/privacy" element={<PrivacyPage capabilities={capabilities} />} />
            </Routes>
          </Suspense>
        </main>
        <AppFooter />
      </div>
    </BrowserRouter>
  )
}

export default App
