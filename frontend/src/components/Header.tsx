import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { HeartHandshake, Menu, Mic, PhoneCall, ShieldCheck, BookOpen, X } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'

interface HeaderProps {
  capabilities: CapabilitiesStatus | null
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: HeartHandshake },
  { to: '/record', label: 'Record & Upload', icon: Mic },
  { to: '/vault', label: 'Memory Vault', icon: BookOpen },
  { to: '/call-companion', label: 'Next Family Call', icon: PhoneCall },
  { to: '/privacy', label: 'Privacy & Consent', icon: ShieldCheck },
]

export function Header({ capabilities }: HeaderProps) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  const apiConfigured = capabilities?.sarvam_api_configured ?? false

  return (
    <header className="sticky top-0 z-30 border-b border-warmborder bg-paper/95 shadow-soft backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/40 bg-walnut text-paper shadow-soft">
            <HeartHandshake className="h-5 w-5 text-gold-soft" />
          </div>
          <div>
            <span className="font-serif text-xl font-semibold tracking-tight text-ink whitespace-nowrap">
              Smritiya AI
            </span>
            <p className="hidden font-hand text-sm leading-none text-sepia lg:block whitespace-nowrap">
              Every Voice Holds a Memory
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || (to !== '/' && pathname.startsWith(to))
            return (
              <Link
                key={to}
                to={to}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 font-sans text-sm font-medium transition ${
                  active
                    ? 'border border-warmborder bg-aged/80 text-terracotta-dark shadow-sm'
                    : 'border border-transparent text-sepia hover:bg-aged/45 hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-sans text-xs font-medium sm:inline-flex ${
              apiConfigured
                ? 'border-olive/35 bg-olive-soft text-olive-dark'
                : 'border-warmborder bg-card text-sepia'
            }`}
            title={
              apiConfigured
                ? 'Sarvam API key configured on backend'
                : 'SARVAM_API_KEY not yet configured in .env'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${apiConfigured ? 'bg-olive' : 'bg-gold'}`}
            />
            {apiConfigured ? 'Sarvam Connected' : 'Key Pending'}
          </span>

          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-warmborder bg-paper text-ink lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-warmborder bg-paper px-4 py-3 lg:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || (to !== '/' && pathname.startsWith(to))
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium ${
                    active ? 'border border-warmborder bg-aged/80 text-terracotta-dark' : 'text-ink hover:bg-aged/45'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </header>
  )
}
