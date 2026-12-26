import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { HomePage } from '../pages/HomePage'
import { CreateCompanionPage } from '../pages/CreateCompanionPage'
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
})
