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
      <div className="min-h-screen bg-ivory text-espresso flex flex-col">
        <Header capabilities={capabilities} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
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
        <footer className="border-t border-sand bg-cream/60 py-5 text-center text-xs text-umber">
          Smritiya AI · Built for Sarvam AI Year-End Hackathon (Resolution 06: Call Family More) · Private-first family memory preservation
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
