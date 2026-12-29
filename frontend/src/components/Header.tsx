import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { fetchWorkspaceSummary } from '../lib/api'
import type { CapabilitiesStatus, WorkspaceSummary } from '../types'
import { BrandMark } from './archive/BrandMark'

interface HeaderProps {
  capabilities: CapabilitiesStatus | null
}

const PRIMARY_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/companions', label: 'People' },
  { to: '/vault', label: 'Memories' },
  { to: '/conversations', label: 'Conversations' },
]

const ARCHIVE_MENU_ITEMS = [
  { to: '/call', label: 'Start a conversation' },
  { to: '/timeline', label: 'Family timeline' },
  { to: '/family', label: 'Family connections' },
  { to: '/record', label: 'Record a story' },
  { to: '/documents', label: 'Family documents' },
  { to: '/legacy', label: 'Saved messages' },
  { to: '/call-companion', label: 'Call companion' },
  { to: '/privacy', label: 'Privacy & consent' },
  { to: '/companions/new', label: 'Add a family member' },
]

export function Header({ capabilities }: HeaderProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null)

  const toggleBtnRef = useRef<HTMLButtonElement | null>(null)
  const archiveContainerRef = useRef<HTMLDivElement | null>(null)
  const notifContainerRef = useRef<HTMLDivElement | null>(null)
  const archivePanelId = useId()
  const notifPanelId = useId()

  useEffect(() => {
    setMobileOpen(false)
    setArchiveOpen(false)
    setNotifOpen(false)
  }, [pathname])

  useEffect(() => {
    const controller = new AbortController()
    fetchWorkspaceSummary(false, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSummary(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary(null)
      })
    return () => {
      controller.abort()
    }
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen && !archiveOpen && !notifOpen && !searchOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setArchiveOpen(false)
        setNotifOpen(false)
        setSearchOpen(false)
        if (mobileOpen) {
          setMobileOpen(false)
          toggleBtnRef.current?.focus()
        }
      }
    }
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (archiveOpen && archiveContainerRef.current && !archiveContainerRef.current.contains(target)) {
        setArchiveOpen(false)
      }
      if (notifOpen && notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotifOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('mousedown', handleOutside)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('mousedown', handleOutside)
    }
  }, [mobileOpen, archiveOpen, notifOpen, searchOpen])

  const isNavActive = (to: string) => {
    if (to === '/') return pathname === '/'
    if (to === '/companions') return pathname === '/companions' || pathname.startsWith('/companions/')
    if (to === '/conversations') return pathname === '/conversations' || pathname.startsWith('/call')
    if (to === '/vault') {
      return (
        pathname.startsWith('/vault') ||
        pathname.startsWith('/memories') ||
        pathname.startsWith('/voice-bridge')
      )
    }
    return pathname.startsWith(to)
  }

  const archiveActive = ARCHIVE_MENU_ITEMS.some(
    (item) => item.to !== '/companions/new' && pathname.startsWith(item.to),
  )

  const pendingContributions = summary?.pending_contributions ?? []
  const pendingVoices = summary?.pending_voice_profiles ?? []
  const notificationCount = pendingContributions.length + pendingVoices.length

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = searchQuery.trim()
    setSearchOpen(false)
    if (trimmed) {
      navigate(`/vault?q=${encodeURIComponent(trimmed)}`)
    } else {
      navigate('/vault')
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#D9D5CA] bg-[#FAF9F5]/95 text-[#292D28] backdrop-blur-sm">
      <div className="archive-wide flex h-16 items-center justify-between gap-4">
        <Link
          to="/"
          className="group flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg py-1 transition hover:opacity-85"
        >
          <BrandMark size={30} />
          <span className="font-editorial text-xl tracking-tight text-[#292D28] whitespace-nowrap">
            Smritiya AI
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {PRIMARY_ITEMS.map(({ to, label }) => {
            const active = isNavActive(to)
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm transition ${
                  active
                    ? 'font-medium text-[#292D28]'
                    : 'text-[#77786E] hover:bg-[#EAE6DC]/60 hover:text-[#292D28]'
                }`}
              >
                <span>{label}</span>
                {active && (
                  <span
                    className="absolute bottom-0.5 left-3.5 right-3.5 h-[1.5px] rounded-full bg-[#35483A]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )
          })}

          <div ref={archiveContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setArchiveOpen((v) => !v)}
              aria-expanded={archiveOpen}
              aria-controls={archivePanelId}
              className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3.5 py-2 font-sans text-sm transition ${
                archiveActive || archiveOpen
                  ? 'font-medium text-[#292D28]'
                  : 'text-[#77786E] hover:bg-[#EAE6DC]/60 hover:text-[#292D28]'
              }`}
            >
              <span>Family Archive</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  archiveOpen ? 'rotate-180 text-[#35483A]' : 'text-[#77786E]'
                }`}
                aria-hidden="true"
              />
              {archiveActive && (
                <span
                  className="absolute bottom-0.5 left-3.5 right-3.5 h-[1.5px] rounded-full bg-[#35483A]"
                  aria-hidden="true"
                />
              )}
            </button>

            {archiveOpen && (
              <div
                id={archivePanelId}
                className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-[#D9D5CA] bg-[#FAF9F5] p-1.5 shadow-editorial"
              >
                <ul className="space-y-0.5">
                  {ARCHIVE_MENU_ITEMS.map(({ to, label }) => {
                    const active = pathname === to
                    return (
                      <li key={to}>
                        <Link
                          to={to}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setArchiveOpen(false)}
                          className={`flex min-h-[38px] items-center rounded-lg px-3 py-1.5 font-sans text-[13px] transition ${
                            active
                              ? 'bg-[#EAE6DC] font-medium text-[#292D28]'
                              : 'text-[#77786E] hover:bg-[#F3F0E9] hover:text-[#292D28]'
                          }`}
                        >
                          {label}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {searchOpen ? (
            <form onSubmit={handleSearchSubmit} className="hidden items-center gap-1.5 sm:flex">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search memories..."
                aria-label="Search memories"
                autoFocus
                className="h-9 w-48 rounded-lg border border-[#D9D5CA] bg-[#F3F0E9] px-3 font-sans text-xs text-[#292D28] placeholder-[#77786E] focus:border-[#414B3B] focus:bg-[#FAF9F5] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#77786E] hover:bg-[#EAE6DC] hover:text-[#292D28]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search memories"
              className="hidden h-9 w-9 items-center justify-center rounded-lg text-[#77786E] transition hover:bg-[#EAE6DC]/70 hover:text-[#292D28] sm:inline-flex"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {notificationCount > 0 && (
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-expanded={notifOpen}
                aria-controls={notifPanelId}
                aria-label={`${notificationCount} archive updates needing review`}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#292D28] transition hover:bg-[#EAE6DC]/70"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#A66D53]" />
              </button>

              {notifOpen && (
                <div
                  id={notifPanelId}
                  className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-[#D9D5CA] bg-[#FAF9F5] p-3 shadow-editorial"
                >
                  <p className="border-b border-[#D9D5CA] pb-2 font-sans text-xs font-medium text-[#292D28]">
                    Archive notifications
                  </p>
                  <ul className="mt-2 space-y-2">
                    {pendingContributions.map((item) => (
                      <li key={item.id}>
                        <Link
                          to="/family"
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg px-2.5 py-2 text-xs transition hover:bg-[#F3F0E9]"
                        >
                          <span className="font-medium text-[#292D28]">{item.title}</span>
                          <span className="mt-0.5 block text-[#77786E]">
                            Contribution from {item.contributor_name} awaiting review
                          </span>
                        </Link>
                      </li>
                    ))}
                    {pendingVoices.map((vp) => (
                      <li key={vp.id}>
                        <Link
                          to="/companions"
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg px-2.5 py-2 text-xs transition hover:bg-[#F3F0E9]"
                        >
                          <span className="font-medium text-[#292D28]">{vp.family_member_name}</span>
                          <span className="mt-0.5 block text-[#77786E]">
                            Voice profile status: {vp.status.replace('_', ' ')}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <Link
            to="/settings"
            aria-label="Settings"
            title={
              capabilities?.sarvam_api_configured
                ? 'Settings and service health'
                : 'Settings (Sarvam API key pending)'
            }
            aria-current={pathname === '/settings' ? 'page' : undefined}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 font-sans text-sm transition ${
              pathname === '/settings'
                ? 'bg-[#EAE6DC] font-medium text-[#292D28]'
                : 'text-[#77786E] hover:bg-[#EAE6DC]/70 hover:text-[#292D28]'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">Settings</span>
          </Link>

          <button
            ref={toggleBtnRef}
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D9D5CA] bg-[#FAF9F5] text-[#292D28] transition hover:bg-[#EAE6DC] lg:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-nav-drawer"
          className="border-t border-[#D9D5CA] bg-[#FAF9F5] px-4 py-4 lg:hidden"
          aria-label="Mobile navigation"
        >
          <div className="archive-wide flex flex-col gap-1 px-0">
            <form onSubmit={handleSearchSubmit} className="mb-3 flex gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search memories..."
                aria-label="Search memories"
                className="input-field"
              />
              <button type="submit" className="btn-secondary shrink-0">
                Search
              </button>
            </form>

            {[...PRIMARY_ITEMS, ...ARCHIVE_MENU_ITEMS].map(({ to, label }) => {
              const active = pathname === to
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center rounded-lg px-3.5 py-2 font-sans text-sm transition ${
                    active
                      ? 'bg-[#EAE6DC] font-medium text-[#292D28]'
                      : 'text-[#77786E] hover:bg-[#F3F0E9] hover:text-[#292D28]'
                  }`}
                >
                  {label}
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </header>
  )
}
