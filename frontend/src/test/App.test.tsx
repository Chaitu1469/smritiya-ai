import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { Header } from '../components/Header'
import { ConsentModal } from '../components/ConsentModal'
import { CreateCompanionPage } from '../pages/CreateCompanionPage'
import { FamilyHubPage } from '../pages/FamilyHubPage'
import { HomePage } from '../pages/HomePage'
import { SettingsPage } from '../pages/SettingsPage'
import { TimelinePage } from '../pages/TimelinePage'
import type { CapabilitiesStatus } from '../types'

const mockCaps: CapabilitiesStatus = {
  sarvam_api_configured: false,
  sarvam_base_url: 'https://api.sarvam.ai',
  realtime_voice_enabled: true,
  products: {},
}

describe('Smritiya AI — A Living Family Archive UI', () => {
  it('renders HomePage editorial copy, CTAs, and genuine empty state', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as Response)

    render(
      <MemoryRouter>
        <HomePage capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getByText('YOUR FAMILY ARCHIVE')).toBeInTheDocument()
    expect(screen.getByText('Some memories deserve to stay close.')).toBeInTheDocument()
    expect(
      screen.getByText('Keep the voices, stories and moments of the people who matter within reach.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Start a conversation/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Explore memories/i })).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText("Your family's stories begin with a voice.")).toBeInTheDocument()
      expect(
        screen.getByText('Create your first companion and preserve a memory.'),
      ).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('hides notifications when workspace has zero pending items and keeps primary navigation restrained', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        storage: { total_bytes: 0, total_files: 0, by_category: {} },
        counts: { companions: 0, memories: 0, pending_contributions: 0, pending_voice_profiles: 0 },
        pending_contributions: [],
        recent_contributions: [],
        pending_voice_profiles: [],
        service_health: [],
      }),
    } as Response)

    render(
      <MemoryRouter>
        <Header capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'People' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Memories' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conversations' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Family Archive' })).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.queryByLabelText(/archive updates needing review/i)).not.toBeInTheDocument()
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

  it('renders 8-step CreateCompanionPage with memorial authorization disclosure', () => {
    render(
      <MemoryRouter>
        <CreateCompanionPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Add a family member')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1. Person details' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '4. Consent check' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '8. Save companion' })).toBeInTheDocument()
    expect(screen.getByText(/Memorial archive for someone who has passed away/i)).toBeInTheDocument()
  })

  it('renders TimelinePage and FamilyHubPage cleanly without synthetic seed records', async () => {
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
      expect(screen.getByText(/No timeline milestones recorded yet/i)).toBeInTheDocument()
    })
    unmount()

    render(
      <MemoryRouter>
        <FamilyHubPage />
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Family connections' })).toBeInTheDocument()
      expect(screen.getByText(/No family connections recorded yet/i)).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('renders SettingsPage showing honest backend key and health state', async () => {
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
      expect(screen.getByText('Key unset')).toBeInTheDocument()
    })
    vi.restoreAllMocks()
  })
})
