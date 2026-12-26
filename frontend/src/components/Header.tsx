import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Home, Menu, Mic, PhoneCall, ShieldCheck, X } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'
import { BrandMark } from './archive/BrandMark'

interface HeaderProps {
  capabilities: CapabilitiesStatus | null
}

const NAV_ITEMS = [
  { to: '/', label: 'Archive', icon: Home },
  { to: '/record', label: 'Record & Upload', icon: Mic },
  { to: '/vault', label: 'Memory Vault', icon: BookOpen },
  { to: '/call-companion', label: 'Next Family Call', icon: PhoneCall },
  { to: '/privacy', label: 'Privacy & Consent', icon: ShieldCheck },
]

export function Header({ capabilities }: HeaderProps) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null)

  const apiConfigured = capabilities?.sarvam_api_configured ?? false

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        toggleBtnRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open])

  return (
    <header className="sticky top-0 z-40 border-b border-brass/30 bg-midnight/95 text-warmwhite backdrop-blur-sm">
      <div className="archive-container flex items-center justify-between gap-2 py-2.5 lg:gap-4">
        <Link
          to="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 rounded-sm py-0.5 transition hover:opacity-95"
        >
          <BrandMark size={38} />
          <div>
            <span className="font-serif text-xl font-semibold tracking-wide text-warmwhite whitespace-nowrap">
              Smritiya AI
            </span>
            <p className="hidden font-sans text-[10px] uppercase tracking-[0.2em] text-brass-soft/90 xl:block whitespace-nowrap">
              The Living Family Archive
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-0.5 lg:flex xl:gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active =
              pathname === to ||
              (to === '/vault' &&
                (pathname.startsWith('/vault') ||
                  pathname.startsWith('/memories') ||
                  pathname.startsWith('/voice-bridge'))) ||
              (to !== '/' && to !== '/vault' && pathname.startsWith(to))
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-2 font-sans text-[13px] font-medium transition xl:px-3 ${
                  active ? 'text-warmwhite' : 'text-ivory/80 hover:text-warmwhite'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-brass-soft' : 'text-ivory/70'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {active && (
                  <span
                    className="absolute bottom-0 left-2.5 right-2.5 h-[2px] bg-brass xl:left-3 xl:right-3"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-sm border px-2.5 py-1.5 font-sans text-[11px] font-medium uppercase tracking-[0.1em] sm:inline-flex ${
              apiConfigured
                ? 'border-olive/60 bg-deepforest text-warmwhite'
                : 'border-brass/40 bg-walnut text-brass-soft'
            }`}
            title={
              apiConfigured
                ? 'Sarvam API key configured on backend'
                : 'SARVAM_API_KEY not yet configured in .env'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${apiConfigured ? 'bg-olive-soft' : 'bg-brass'}`}
              aria-hidden="true"
            />
            {apiConfigured ? 'Sarvam Connected' : 'Key Pending'}
          </span>

          <button
            ref={toggleBtnRef}
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-brass/45 bg-walnut text-warmwhite transition hover:border-brass lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-nav-drawer"
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="mobile-nav-drawer"
          className="border-t border-brass/25 bg-walnut px-4 py-3 lg:hidden"
          aria-label="Mobile navigation"
        >
          <div className="archive-container flex flex-col gap-1 px-0">
            <div className="mb-1 flex items-center justify-between border-b border-brass/20 px-3 py-2 text-xs text-brass-soft sm:hidden">
              <span className="uppercase tracking-[0.14em]">Backend Status</span>
              <span className="font-semibold text-warmwhite">
                {apiConfigured ? 'Sarvam Connected' : 'Key Pending'}
              </span>
            </div>
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active =
                pathname === to ||
                (to === '/vault' &&
                  (pathname.startsWith('/vault') ||
                    pathname.startsWith('/memories') ||
                    pathname.startsWith('/voice-bridge'))) ||
                (to !== '/' && to !== '/vault' && pathname.startsWith(to))
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center gap-3 rounded-sm px-3.5 py-2.5 font-sans text-sm font-medium transition ${
                    active
                      ? 'border-l-2 border-brass bg-midnight text-warmwhite'
                      : 'text-ivory/85 hover:bg-midnight/60 hover:text-warmwhite'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-brass-soft' : 'text-ivory/75'}`}
                    aria-hidden="true"
                  />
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
