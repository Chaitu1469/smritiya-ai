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
    <header className="sticky top-0 z-30 border-b border-gold/40 bg-walnut text-paper shadow-soft">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-3 rounded-md py-0.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-gold/55 bg-espresso text-gold shadow-soft">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <span className="font-serif text-xl font-semibold tracking-wide text-paper whitespace-nowrap">
              Smritiya AI
            </span>
            <p className="hidden font-hand text-sm leading-none text-antique/85 xl:block whitespace-nowrap">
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
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-1.5 font-sans text-sm font-medium transition ${
                  active
                    ? 'border-gold text-paper'
                    : 'border-transparent text-antique/80 hover:border-gold/40 hover:text-paper'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-gold' : 'text-antique/70'}`} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5">
          <span
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-sans text-xs font-medium sm:inline-flex ${
              apiConfigured
                ? 'border-olive/60 bg-olive/25 text-paper'
                : 'border-gold/45 bg-espresso text-antique'
            }`}
            title={
              apiConfigured
                ? 'Sarvam API key configured on backend'
                : 'SARVAM_API_KEY not yet configured in .env'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${apiConfigured ? 'bg-olive-soft' : 'bg-gold'}`}
            />
            {apiConfigured ? 'Sarvam Connected' : 'Key Pending'}
          </span>

          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-gold/45 bg-espresso text-paper lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-gold/30 bg-espresso px-4 py-3 lg:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || (to !== '/' && pathname.startsWith(to))
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3.5 py-2.5 font-sans text-sm font-medium transition ${
                    active
                      ? 'border border-gold/45 bg-walnut text-paper'
                      : 'text-antique/90 hover:bg-walnut/60 hover:text-paper'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-gold' : 'text-antique/75'}`} />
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
