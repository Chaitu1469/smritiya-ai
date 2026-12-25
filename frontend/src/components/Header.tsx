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
    <header className="sticky top-0 z-30 border-b border-sand/90 bg-ivory/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-terracotta text-white shadow-soft">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <span className="font-serif text-lg font-semibold tracking-tight text-espresso whitespace-nowrap">
              Smritiya AI
            </span>
            <p className="hidden text-[11px] font-medium text-umber lg:block whitespace-nowrap">
              Every Voice Holds a Memory
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || (to !== '/' && pathname.startsWith(to))
            return (
              <Link
                key={to}
                to={to}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-cream text-terracotta-dark shadow-sm'
                    : 'text-umber hover:bg-cream/60 hover:text-espresso'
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
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium sm:inline-flex ${
              apiConfigured
                ? 'bg-forest-soft text-forest'
                : 'bg-cream text-umber border border-sand'
            }`}
            title={
              apiConfigured
                ? 'Sarvam API key configured on backend'
                : 'SARVAM_API_KEY not yet configured in .env'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${apiConfigured ? 'bg-forest' : 'bg-amberwarm'}`}
            />
            {apiConfigured ? 'Sarvam Connected' : 'Key Pending'}
          </span>

          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sand bg-white text-espresso md:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-sand bg-ivory px-4 py-3 md:hidden" aria-label="Mobile navigation">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || (to !== '/' && pathname.startsWith(to))
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    active ? 'bg-cream text-terracotta-dark' : 'text-espresso hover:bg-cream/60'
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
