import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { HomePage } from '../pages/HomePage'
import { CreateCompanionPage } from '../pages/CreateCompanionPage'
import { TimelinePage } from '../pages/TimelinePage'
import { FamilyHubPage } from '../pages/FamilyHubPage'
import { SettingsPage } from '../pages/SettingsPage'
import { ConsentModal } from '../components/ConsentModal'
import type { CapabilitiesStatus } from '../types'

const mockCaps: CapabilitiesStatus = {
  sarvam_api_configured: false,
  sarvam_base_url: 'https://api.sarvam.ai',
  realtime_voice_enabled: true,
  products: {},
}

describe('Smritiya AI Multi-Companion Platform UI', () => {
  it('renders HomePage headline, Family Voice Library CTAs, and empty state honestly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as Response)

    render(
      <MemoryRouter>
        <HomePage capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Some voices deserve to stay with us forever.')).toBeInTheDocument()
    expect(screen.getByText('Create a Family Voice')).toBeInTheDocument()
    expect(screen.getByText('Explore Your Memories')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText(/No family voice companions created yet/i)).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('requires explicit checkboxes before confirming voice cloning consent', () => {
    render(
      <ConsentModal
        open={true}
        speakerName="Thatha"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    )

    const confirmBtn = screen.getByRole('button', { name: /Confirm Voice Consent/i })
    expect(confirmBtn).toBeDisabled()
  })

  it('renders 6-step guided CreateCompanionPage with ethical memorial disclosure', () => {
    render(
      <MemoryRouter>
        <CreateCompanionPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Create a Family Voice Companion')).toBeInTheDocument()
    expect(screen.getByText('1. Person Details')).toBeInTheDocument()
    expect(screen.getByText('5. Consent & Rights')).toBeInTheDocument()
    expect(screen.getByText(/Memorial Companion \(Loved one has passed away\)/i)).toBeInTheDocument()
  })

  it('renders TimelinePage and FamilyHubPage empty states cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/graph')) {
        return { ok: true, json: async () => ({ nodes: [], edges: [], relationships: [] }) } as Response
      }
      return { ok: true, json: async () => [] } as Response
    })

    const { unmount } = render(
      <MemoryRouter>
        <TimelinePage />
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText(/No family timeline events recorded yet/i)).toBeInTheDocument()
    })
    unmount()

    render(
      <MemoryRouter>
        <FamilyHubPage />
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText(/Family Connections/i)).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('renders SettingsPage showing unprobed service health honestly when API key is unset', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        sarvam_api_configured: false,
        masked_api_key: 'Not configured',
        sarvam_base_url: 'https://api.sarvam.ai',
        models: { stt: 'saaras:v4', conversation: 'sarvam-105b-conversations', story: 'sarvam-105b' },
        storage: { total_bytes: 0, total_files: 0, by_category: {} },
        preferences: {
          retain_conversation_audio: true,
          retain_conversation_transcripts: true,
          default_response_length: 'balanced',
          default_language: 'te-IN',
          auto_vad_enabled: true,
        },
        service_health: [],
        recent_usage: [],
      }),
    } as Response)

    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Not configured')).toBeInTheDocument()
      expect(screen.getByText('SARVAM_API_KEY Unset')).toBeInTheDocument()
    })
    vi.restoreAllMocks()
  })
})
