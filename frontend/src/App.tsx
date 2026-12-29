import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { fetchCapabilities } from './lib/api'
import type { CapabilitiesStatus } from './types'
import { Header } from './components/Header'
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
    <div className="archive-wide py-12" role="status" aria-label="Loading view">
      <div className="skeleton-stone h-8 w-48" />
    </div>
  )
}

function PageTitleUpdater() {
  const { pathname } = useLocation()
  useEffect(() => {
    const map: Array<[string, string]> = [
      ['/companions/new', 'Add a family member'],
      ['/companions/', 'Family biography'],
      ['/companions', 'People'],
      ['/call/', 'Listening room'],
      ['/call-companion', 'Call companion'],
      ['/call', 'Start a conversation'],
      ['/vault', 'Memories'],
      ['/timeline', 'Family timeline'],
      ['/family', 'Family connections'],
      ['/conversations', 'Conversations'],
      ['/legacy', 'Saved messages'],
      ['/privacy', 'Privacy & consent'],
      ['/settings', 'Settings'],
      ['/record', 'Record a story'],
      ['/documents', 'Family documents'],
      ['/memories/', 'Memory'],
      ['/voice-bridge/', 'Voice bridge'],
    ]
    const match = map.find(([prefix]) => pathname.startsWith(prefix))
    document.title = match
      ? `${match[1]} — Smritiya AI`
      : 'Smritiya AI — Every Voice Holds a Memory'
  }, [pathname])
  return null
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
    return () => {
      controller.abort()
    }
  }, [])

  return (
    <BrowserRouter>
      <PageTitleUpdater />
      <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F3F0E9] text-[#292D28]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#35483A] focus:px-4 focus:py-2 focus:font-sans focus:text-sm focus:font-medium focus:text-[#FAF9F5] focus:shadow-editorial"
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
        <footer className="border-t border-[#D9D5CA] bg-[#EAE6DC] py-8 text-[#77786E]">
          <div className="archive-wide flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <p className="font-editorial text-base text-[#292D28]">
                Smritiya AI — Every Voice Holds a Memory.
              </p>
              <p className="font-sans text-xs text-[#77786E]">
                A living family archive for preserving voices, stories, and conversations across generations.
              </p>
            </div>
            <p className="font-sans text-xs text-[#77786E]">
              Server-side credentials · Authorized voice consent
            </p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
