import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HomePage } from '../pages/HomePage'
import { ConsentModal } from '../components/ConsentModal'
import type { CapabilitiesStatus } from '../types'

const mockCaps: CapabilitiesStatus = {
  sarvam_api_configured: false,
  sarvam_base_url: 'https://api.sarvam.ai',
  products: {
    saaras: { status: 'awaiting_api_key', model: 'saaras:v4', detail: 'Pending' },
    sarvam_105b: { status: 'awaiting_api_key', model: 'sarvam-105b', detail: 'Pending' },
    content_studio_ivc: { status: 'awaiting_api_key', enabled: true, detail: 'Pending' },
    bulbul_fallback: { status: 'awaiting_api_key', model: 'bulbul:v4-flash', detail: 'Pending' },
    mayura_translate: { status: 'evaluated_fallback', model: 'mayura:v1', detail: 'Evaluated' },
  },
}

describe('Smritiya AI UI', () => {
  it('renders HomePage headline, primary actions, and empty state honestly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    )

    render(
      <MemoryRouter>
        <HomePage capabilities={mockCaps} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Every Voice Holds a Memory.')).toBeInTheDocument()
    expect(screen.getByText('Record a Memory')).toBeInTheDocument()
    expect(screen.getByText('Prepare for a Family Call')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Your family vault is ready for its first story')).toBeInTheDocument()
    })
  })

  it('requires explicit checkboxes before confirming voice cloning consent', () => {
    const onConfirm = vi.fn()
    render(
      <ConsentModal
        open={true}
        speakerName="Thatha"
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    )

    const confirmBtn = screen.getByRole('button', { name: /Confirm Voice Consent/i })
    expect(confirmBtn).toBeDisabled()
  })
})
