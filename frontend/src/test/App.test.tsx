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

describe('Smritiya AI — Living Family Archive UI', () => {
  it('renders HomePage with original family illustration, 6 editorial sections, and welcoming empty state', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [],
    } as Response)

    render(
      <MemoryRouter>
        <HomePage capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Every family has a story worth keeping.')).toBeInTheDocument()
    expect(
      screen.getByText('Bring memories closer. Preserve familiar voices. Stay connected with the people who matter.'),
    ).toBeInTheDocument()
    expect(
      screen.getByAltText(/Original multi-generational editorial illustration of a warm, diverse family/i),
    ).toHaveAttribute('src', '/images/smritiya-family-illustration.jpg')
    expect(screen.getByAltText(/family memory journal, teacup/i)).toHaveAttribute(
      'src',
      '/images/smritiya-connection-spot.jpg',
    )
    expect(screen.getAllByRole('link', { name: /Create your family space/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('link', { name: /Explore memories/i })).toBeInTheDocument()
    expect(screen.getByText('Your people. Your memories. Always close.')).toBeInTheDocument()
    expect(screen.getByText('How Smritiya works')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Start with someone special.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Add your first family member/i })).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('keeps primary desktop and mobile navigation strictly to 4 clear items', () => {
    render(
      <MemoryRouter>
        <Header capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getAllByRole('link', { name: 'Home' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: 'Family' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: 'Memories' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: 'Settings' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByRole('button', { name: 'Family Archive' })).not.toBeInTheDocument()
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

    expect(screen.getByRole('button', { name: /Confirm Voice Consent/i })).toBeDisabled()
  })

  it('renders simplified 5-step CreateCompanionPage wizard', () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        language_code: 'en-IN',
        tts_language_code: 'en-IN',
        native_supported: true,
        note: '',
        voices: [
          {
            voice_id: 'aparna_en_companion',
            label: 'Aparna (Warm companion)',
            presentation: 'feminine',
            model: 'bulbul:v4-flash',
            language_code: 'en-IN',
            matches_preference: true,
          },
        ],
      }),
    } as Response)

    render(
      <MemoryRouter>
        <CreateCompanionPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Add a family member')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1. Details & photo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2. Optional voice' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '3. Voice preference' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '4. Preview voice' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '5. Save & finish' })).toBeInTheDocument()
    expect(screen.getByText(/Memorial profile for someone who has passed away/i)).toBeInTheDocument()
    vi.restoreAllMocks()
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

  it('renders minimal user-friendly SettingsPage without developer clutter', async () => {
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
          simplified_mode: false,
          larger_text: false,
          notifications_enabled: true,
          playback_speed: '1.0',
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
      expect(screen.getByRole('heading', { name: 'Language' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Voice playback' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Microphone' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Accessibility' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Help & support' })).toBeInTheDocument()
      expect(screen.getByText('Not connected yet')).toBeInTheDocument()
    })
    expect(screen.queryByText(/backend\/\.env/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/GET \/v2\/models/i)).not.toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
