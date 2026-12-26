import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { fetchCapabilities } from './lib/api'
import type { CapabilitiesStatus } from './types'
import { Header } from './components/Header'
import { HomePage } from './pages/HomePage'
import { VoiceLibraryPage } from './pages/VoiceLibraryPage'
import { CreateCompanionPage } from './pages/CreateCompanionPage'
import { CompanionDetailPage } from './pages/CompanionDetailPage'
import { CallHubPage } from './pages/CallHubPage'
import { LiveCallPage } from './pages/LiveCallPage'
import { ConversationsPage } from './pages/ConversationsPage'
import { TimelinePage } from './pages/TimelinePage'
import { FamilyHubPage } from './pages/FamilyHubPage'
import { LegacyPage } from './pages/LegacyPage'
import { SettingsPage } from './pages/SettingsPage'
import { RecorderPage } from './pages/RecorderPage'
import { MemoryDetailPage } from './pages/MemoryDetailPage'
import { VoiceBridgePage } from './pages/VoiceBridgePage'
import { VaultPage } from './pages/VaultPage'
import { CallCompanionPage } from './pages/CallCompanionPage'
import { PrivacyPage } from './pages/PrivacyPage'

function PageTitleUpdater() {
  const { pathname } = useLocation()
  useEffect(() => {
    const map: Array<[string, string]> = [
      ['/companions/new', 'Create Voice Companion'],
      ['/companions/', 'Voice Profile'],
      ['/companions', 'Voice Library'],
      ['/call/', 'Live Voice Call'],
      ['/call-companion', 'Family Call Companion'],
      ['/call', 'Live Conversations'],
      ['/vault', 'Memory Vault'],
      ['/timeline', 'Family Timeline'],
      ['/family', 'Family Memory Graph'],
      ['/conversations', 'Conversation History'],
      ['/legacy', 'Saved Messages'],
      ['/privacy', 'Privacy & Consent'],
      ['/settings', 'API Health & Settings'],
      ['/record', 'Record & Upload Memory'],
      ['/memories/', 'Memory Analysis'],
      ['/voice-bridge/', 'Multilingual Voice Bridge'],
    ]
    const match = map.find(([prefix]) => pathname.startsWith(prefix))
    document.title = match
      ? `${match[1]} | Smritiya AI`
      : 'Smritiya AI — Every Voice Holds a Memory'
  }, [pathname])
  return null
}

export function App() {
  const [capabilities, setCapabilities] = useState<CapabilitiesStatus | null>(null)

  useEffect(() => {
    fetchCapabilities()
      .then(setCapabilities)
      .catch(() => setCapabilities(null))
  }, [])

  return (
    <BrowserRouter>
      <PageTitleUpdater />
      <div className="min-h-screen voice-ambient-bg text-[#F4F6FC] flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#46D9C6] focus:px-4 focus:py-2 focus:font-sans focus:text-sm focus:font-semibold focus:text-[#080B12] focus:shadow-voice"
        >
          Skip to main content
        </a>
        <Header capabilities={capabilities} />
        <main id="main-content" className="page-enter w-full flex-1" tabIndex={-1}>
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
            <Route path="/memories/:id" element={<MemoryDetailPage />} />
            <Route path="/voice-bridge/:id" element={<VoiceBridgePage />} />
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/call-companion" element={<CallCompanionPage />} />
            <Route path="/privacy" element={<PrivacyPage capabilities={capabilities} />} />
          </Routes>
        </main>
        <footer className="border-t border-[#243047] bg-[#080B12] py-8 text-[#9AA7BA]">
          <div className="studio-container flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <div className="space-y-1">
              <p className="font-display text-sm font-medium text-[#F4F6FC]">
                Keep their voices close.
              </p>
              <p className="font-sans text-xs text-[#64748B]">
                Smritiya AI · Voice Memory Intelligence · Powered by Sarvam AI
              </p>
            </div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#46D9C6]">
              Server-Side Keys · Consent-Gated Voice · Local Vault
            </p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
