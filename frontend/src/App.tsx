import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { fetchCapabilities } from './lib/api'
import type { CapabilitiesStatus } from './types'
import { Header } from './components/Header'
import { HomePage } from './pages/HomePage'
import { RecorderPage } from './pages/RecorderPage'
import { MemoryDetailPage } from './pages/MemoryDetailPage'
import { VoiceBridgePage } from './pages/VoiceBridgePage'
import { VaultPage } from './pages/VaultPage'
import { CallCompanionPage } from './pages/CallCompanionPage'
import { PrivacyPage } from './pages/PrivacyPage'

export function App() {
  const [capabilities, setCapabilities] = useState<CapabilitiesStatus | null>(null)

  useEffect(() => {
    fetchCapabilities()
      .then(setCapabilities)
      .catch(() => setCapabilities(null))
  }, [])

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-ivory text-ink flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-brass focus:px-4 focus:py-2 focus:font-sans focus:text-sm focus:font-semibold focus:text-midnight focus:shadow-exhibition"
        >
          Skip to main content
        </a>
        <Header capabilities={capabilities} />
        <main id="main-content" className="page-enter w-full flex-1" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<HomePage capabilities={capabilities} />} />
            <Route path="/record" element={<RecorderPage capabilities={capabilities} />} />
            <Route path="/memories/:id" element={<MemoryDetailPage />} />
            <Route path="/voice-bridge/:id" element={<VoiceBridgePage />} />
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/call-companion" element={<CallCompanionPage />} />
            <Route path="/privacy" element={<PrivacyPage capabilities={capabilities} />} />
          </Routes>
        </main>
        <footer className="border-t border-brass/30 bg-midnight py-8 text-ivory">
          <div className="archive-container flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <div className="space-y-1">
              <p className="font-serif text-lg italic text-warmwhite">
                Preserve their stories. Understand their voices. Stay closer.
              </p>
              <p className="font-sans text-xs tracking-wide text-ivory/80">
                Smritiya AI · The Living Family Archive · Resolution 06: Call Family More
              </p>
            </div>
            <p className="font-sans text-[11px] uppercase tracking-[0.18em] text-brass-soft">
              Private-first · Built for Sarvam AI Hackathon
            </p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
