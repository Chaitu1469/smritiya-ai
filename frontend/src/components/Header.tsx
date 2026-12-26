import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AudioWaveform,
  BookOpen,
  CalendarClock,
  ChevronDown,
  History,
  Home,
  Menu,
  Network,
  PhoneCall,
  PlusCircle,
  ScrollText,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { CapabilitiesStatus } from '../types'
import { BrandMark } from './archive/BrandMark'

interface HeaderProps {
  capabilities: CapabilitiesStatus | null
}

const PRIMARY_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/companions', label: 'Voice Library', icon: AudioWaveform },
  { to: '/call', label: 'Live Call', icon: PhoneCall },
  { to: '/vault', label: 'Memory Vault', icon: BookOpen },
  { to: '/timeline', label: 'Timeline', icon: CalendarClock },
  { to: '/family', label: 'Connections', icon: Network },
]

const SECONDARY_ITEMS = [
  { to: '/legacy', label: 'Saved Messages', icon: ScrollText },
  { to: '/conversations', label: 'Conversations', icon: History },
  { to: '/privacy', label: 'Privacy & Consent', icon: ShieldCheck },
  { to: '/settings', label: 'Settings & Health', icon: Settings },
  { to: '/companions/new', label: 'Create Companion', icon: PlusCircle },
]

export function Header({ capabilities }: HeaderProps) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const moreContainerRef = useRef<HTMLDivElement | null>(null)
  const morePanelId = useId()

  const apiConfigured = capabilities?.sarvam_api_configured ?? false

  useEffect(() => {
    setOpen(false)
    setMoreOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open && !moreOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (moreOpen) setMoreOpen(false)
        if (open) {
          setOpen(false)
          toggleBtnRef.current?.focus()
        }
      }
    }
    const handleOutside = (e: MouseEvent) => {
      if (moreOpen && moreContainerRef.current && !moreContainerRef.current.contains(e.target as Node)) {
        setMoreOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('mousedown', handleOutside)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('mousedown', handleOutside)
    }
  }, [open, moreOpen])

  const isNavActive = (to: string) => {
    if (to === '/') return pathname === '/'
    if (to === '/companions') return pathname === '/companions' || pathname.startsWith('/companions/')
    if (to === '/call') return pathname === '/call' || pathname.startsWith('/call/')
    if (to === '/vault') {
      return (
        pathname.startsWith('/vault') ||
        pathname.startsWith('/record') ||
        pathname.startsWith('/memories') ||
        pathname.startsWith('/voice-bridge') ||
        pathname.startsWith('/call-companion')
      )
    }
    return pathname.startsWith(to)
  }

  const secondaryActive = SECONDARY_ITEMS.some((i) => isNavActive(i.to) && i.to !== '/companions/new')

  return (
    <header className="sticky top-0 z-40 border-b border-[#243047] bg-[#080B12]/90 text-[#F4F6FC] backdrop-blur-md">
      <div className="studio-container flex items-center justify-between gap-2 py-2.5 lg:gap-4">
        <Link
          to="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg py-0.5 transition hover:opacity-95"
        >
          <BrandMark size={36} />
          <div>
            <span className="font-display text-lg font-semibold tracking-tight text-[#F4F6FC] whitespace-nowrap">
              Smritiya AI
            </span>
            <p className="hidden font-mono-data text-[10px] uppercase tracking-[0.18em] text-[#46D9C6] 2xl:block whitespace-nowrap">
              Voice Memory Intelligence
            </p>
          </div>
        </Link>

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary">
          {PRIMARY_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isNavActive(to)
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 font-sans text-[13px] font-medium transition xl:px-3 ${
                  active
                    ? 'bg-[#121A29] text-[#F4F6FC]'
                    : 'text-[#9AA7BA] hover:bg-[#121A29]/60 hover:text-[#F4F6FC]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#46D9C6]' : 'text-[#64748B]'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {active && (
                  <span
                    className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#8B7CFF]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )
          })}

          <div ref={moreContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              aria-controls={morePanelId}
              className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2 font-sans text-[13px] font-medium transition xl:px-3 ${
                secondaryActive || moreOpen
                  ? 'bg-[#121A29] text-[#F4F6FC]'
                  : 'text-[#9AA7BA] hover:bg-[#121A29]/60 hover:text-[#F4F6FC]'
              }`}
            >
              <span>Workspace</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180 text-[#46D9C6]' : 'text-[#64748B]'}`}
                aria-hidden="true"
              />
              {secondaryActive && (
                <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#8B7CFF]" aria-hidden="true" />
              )}
            </button>

            {moreOpen && (
              <div
                id={morePanelId}
                className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-[#243047] bg-[#121A29] p-1.5 shadow-panel"
              >
                <ul className="space-y-0.5">
                  {SECONDARY_ITEMS.map(({ to, label, icon: Icon }) => {
                    const active = pathname === to
                    return (
                      <li key={to}>
                        <Link
                          to={to}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setMoreOpen(false)}
                          className={`flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 py-2 font-sans text-xs font-medium transition ${
                            active
                              ? 'bg-[#182235] text-[#F4F6FC]'
                              : 'text-[#9AA7BA] hover:bg-[#182235]/70 hover:text-[#F4F6FC]'
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 ${active ? 'text-[#46D9C6]' : 'text-[#8B7CFF]'}`}
                            aria-hidden="true"
                          />
                          <span>{label}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/settings"
            className={`hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-mono-data text-[11px] font-medium uppercase tracking-[0.1em] transition sm:inline-flex ${
              apiConfigured
                ? 'border-[#4DD4A5]/40 bg-[#4DD4A5]/10 text-[#4DD4A5] hover:border-[#4DD4A5]/70'
                : 'border-[#243047] bg-[#121A29] text-[#9AA7BA] hover:border-[#8B7CFF]/60'
            }`}
            title={
              apiConfigured
                ? 'Open Settings to test live Sarvam connectivity'
                : 'SARVAM_API_KEY not configured yet'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${apiConfigured ? 'bg-[#4DD4A5]' : 'bg-[#64748B]'}`}
              aria-hidden="true"
            />
            {apiConfigured ? 'Sarvam Ready' : 'Key Pending'}
          </Link>

          <button
            ref={toggleBtnRef}
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#243047] bg-[#121A29] text-[#F4F6FC] transition hover:border-[#8B7CFF]/60 lg:hidden"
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
          className="border-t border-[#243047] bg-[#0D1220] px-4 py-3 lg:hidden"
          aria-label="Mobile navigation"
        >
          <div className="studio-container flex flex-col gap-1 px-0">
            <div className="mb-1 flex items-center justify-between border-b border-[#243047] px-3 py-2 font-mono-data text-xs text-[#9AA7BA] sm:hidden">
              <span className="uppercase tracking-[0.14em]">Sarvam Backend</span>
              <span className={apiConfigured ? 'text-[#4DD4A5]' : 'text-[#9AA7BA]'}>
                {apiConfigured ? 'Sarvam Ready' : 'Key Pending'}
              </span>
            </div>
            {[...PRIMARY_ITEMS, ...SECONDARY_ITEMS].map(({ to, label, icon: Icon }) => {
              const active = pathname === to
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2 font-sans text-sm font-medium transition ${
                    active
                      ? 'border-l-2 border-[#8B7CFF] bg-[#182235] text-[#F4F6FC]'
                      : 'text-[#9AA7BA] hover:bg-[#121A29] hover:text-[#F4F6FC]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-[#46D9C6]' : 'text-[#64748B]'}`}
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
