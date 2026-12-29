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
      <header className="sticky top-0 z-40 border-b border-[#E4E5DC]/80 bg-[#F6F5F0]/88 text-[#28332B] backdrop-blur-md">
        <div className="archive-hero flex h-[4.25rem] items-center justify-between gap-4">
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-full py-1 pr-2 transition hover:opacity-85"
          >
            <BrandMark size={34} />
            <span className="font-editorial text-[1.35rem] leading-none tracking-tight text-[#28332B] whitespace-nowrap">
              Smritiya AI
            </span>
          </Link>

          <nav
            className="hidden items-center gap-1 rounded-full border border-[#E4E5DC] bg-[#FFFFFF]/85 p-1 shadow-subtle md:flex"
            aria-label="Main navigation"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = isActive(to)
              return (
                <Link
                  key={to}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 font-sans text-sm transition duration-150 ${
                    active
                      ? 'bg-[#304A39] font-semibold text-[#FFFFFF] shadow-subtle'
                      : 'text-[#747B70] hover:bg-[#EEF0E8] hover:text-[#28332B]'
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

      {/* Floating mobile bottom navigation bar — accessible, calm, 4 items */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-3 left-3 right-3 z-40 rounded-full border border-[#E4E5DC] bg-[#FFFFFF]/95 px-2 py-1.5 shadow-overlay backdrop-blur-md pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isActive(to)
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 font-sans text-[11px] transition ${
                  active
                    ? 'bg-[#304A39] font-semibold text-[#FFFFFF]'
                    : 'text-[#747B70] hover:bg-[#EEF0E8] hover:text-[#28332B]'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
