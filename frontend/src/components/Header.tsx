import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Home, Settings, Users } from 'lucide-react'
import type { CapabilitiesStatus } from '../types'
import { BrandMark } from './archive/BrandMark'

interface HeaderProps {
  capabilities: CapabilitiesStatus | null
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/companions', label: 'Family', icon: Users },
  { to: '/vault', label: 'Memories', icon: BookOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function Header(_props: HeaderProps) {
  const { pathname } = useLocation()

  const isActive = (to: string) => {
    if (to === '/') return pathname === '/'
    if (to === '/companions') {
      return pathname === '/companions' || pathname.startsWith('/companions/') || pathname.startsWith('/call')
    }
    if (to === '/vault') {
      return (
        pathname.startsWith('/vault') ||
        pathname.startsWith('/memories') ||
        pathname.startsWith('/record') ||
        pathname.startsWith('/documents') ||
        pathname.startsWith('/voice-bridge') ||
        pathname.startsWith('/timeline') ||
        pathname.startsWith('/family')
      )
    }
    return pathname.startsWith('/settings') || pathname.startsWith('/privacy') || pathname.startsWith('/legacy')
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E3E5DC] bg-[#FFFFFF]/95 text-[#29342D] backdrop-blur-sm">
        <div className="archive-wide flex h-16 items-center justify-between gap-4">
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-xl py-1 transition hover:opacity-85"
          >
            <BrandMark size={32} />
            <span className="font-editorial text-xl tracking-tight text-[#29342D] whitespace-nowrap">
              Smritiya AI
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = isActive(to)
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 font-sans text-sm transition ${
                    active
                      ? 'bg-[#ECEFE8] font-semibold text-[#3E5945]'
                      : 'text-[#72796F] hover:bg-[#F5F4EF] hover:text-[#29342D]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Mobile bottom navigation bar — simple, large touch targets */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E3E5DC] bg-[#FFFFFF]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isActive(to)
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 font-sans text-xs transition ${
                  active
                    ? 'font-semibold text-[#3E5945]'
                    : 'text-[#72796F] hover:text-[#29342D]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
