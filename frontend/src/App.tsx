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
      <div className="archive-atmosphere min-h-screen bg-parchment text-ink flex flex-col">
        <Header capabilities={capabilities} />
        <main className="page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
          <Routes>
            <Route path="/" element={<HomePage capabilities={capabilities} />} />
            <Route path="/record" element={<RecorderPage />} />
            <Route path="/memories/:id" element={<MemoryDetailPage />} />
            <Route path="/voice-bridge/:id" element={<VoiceBridgePage />} />
            <Route path="/vault" element={<VaultPage />} />
            <Route path="/call-companion" element={<CallCompanionPage />} />
            <Route path="/privacy" element={<PrivacyPage capabilities={capabilities} />} />
          </Routes>
        </main>
        <footer className="border-t border-gold/35 bg-walnut py-7 text-center font-sans text-xs text-antique/85">
          <div className="mx-auto max-w-4xl space-y-1.5 px-4">
            <p className="font-serif text-base italic text-paper">
              ✦ Preserve their stories. Understand their voices. Stay closer. ✦
            </p>
            <p className="tracking-wide text-antique/75">
              Smritiya AI · Built for Sarvam AI Year-End Hackathon (Resolution 06: Call Family More) · Private-first family memory archive
            </p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
