import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  FileText,
  Globe2,
  Heart,
  Mic,
  PhoneCall,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react'
import { fetchCompanions, fetchMemories } from '../lib/api'
import { getLanguageLabel } from '../lib/languages'
import type { CapabilitiesStatus, Companion, Memory } from '../types'
import { PersonIdentity } from '../components/PersonIdentity'
import { ErrorAlert, StatusBanner } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'
import { BotanicalSprig, FamilySectionMark } from '../components/archive/BotanicalAccents'

interface HomePageProps {
  capabilities: CapabilitiesStatus | null
}

function formatDate(iso: string): string {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return iso.slice(0, 10)
  }
}

function getFriendlyVoiceStatus(companion: Companion): {
  label: string
  tone: 'forest' | 'olive' | 'peach' | 'stone'
} {
  if (companion.voice_mode === 'bulbul_preset') {
    return { label: 'Narrator voice ready', tone: 'olive' }
  }
  if (companion.voice_status === 'active') {
    return { label: 'Ready to talk', tone: 'forest' }
  }
  if (companion.voice_status === 'failed') {
    return { label: 'Voice needs retry', tone: 'peach' }
  }
  if (companion.voice_profile_id) {
    return { label: 'Voice sample saved', tone: 'olive' }
  }
  return { label: 'Story profile', tone: 'stone' }
}

export function HomePage({ capabilities }: HomePageProps) {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [heroImgFailed, setHeroImgFailed] = useState(false)
  const [spotImgFailed, setSpotImgFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    Promise.all([
      fetchCompanions(false, controller.signal),
      fetchMemories(undefined, controller.signal),
    ])
      .then(([comps, mems]) => {
        if (controller.signal.aborted) return
        setCompanions(comps)
        setMemories(mems)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Unable to load your family space.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
    }
  }, [])

  return (
    <div>
      {/* 1. Split Editorial Hero — Linen + Soft Sage & Peach Organic Washes + Prominent Family Illustration */}
      <section className="hero-canvas relative overflow-hidden border-b border-[#E4E5DC]/80 pb-10 pt-6 sm:pb-14 sm:pt-10 lg:pb-16 lg:pt-12">
        <div className="archive-hero">
          <div className="grid items-center gap-7 md:grid-cols-12 md:gap-8 lg:gap-10">
            {/* Left Copy Column */}
            <div className="space-y-4 md:col-span-5 sm:space-y-5">
              <span className="eyebrow-pill">
                <Heart className="h-3.5 w-3.5 text-[#B56B52]" aria-hidden="true" />
                Private family memory space
              </span>

              <h1 className="font-editorial text-[2.25rem] font-normal leading-[1.06] tracking-tight text-[#28332B] sm:text-[2.65rem] lg:text-[3.5rem]">
                Every family has a story worth keeping.
              </h1>

              <p className="max-w-lg font-sans text-[15px] leading-relaxed text-[#747B70] sm:text-base lg:text-lg">
                Bring memories closer. Preserve familiar voices. Stay connected with the people who matter.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1 sm:gap-3">
                <Link to="/companions/new" className="btn-primary whitespace-nowrap px-6 py-3 text-sm sm:px-7 sm:py-3.5 sm:text-[15px]">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Create your family space
                </Link>
                <Link to="/vault" className="btn-secondary whitespace-nowrap px-5 py-3 text-sm sm:px-6 sm:py-3.5 sm:text-[15px]">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Explore memories
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm text-[#747B70]">
                <Link
                  to="/call"
                  className="inline-flex items-center gap-1.5 font-medium text-[#304A39] transition hover:text-[#223629]"
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  Talk to family
                </Link>
                <span aria-hidden="true" className="text-[#B7C3A9]">·</span>
                <Link
                  to="/record"
                  className="inline-flex items-center gap-1.5 font-medium text-[#304A39] transition hover:text-[#223629]"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Record a story
                </Link>
              </div>
            </div>

            {/* Right Prominent Family Illustration Column */}
            <div className="relative md:col-span-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-4 -left-4 hidden h-28 w-28 rounded-full bg-[#B7C3A9]/40 blur-2xl sm:block"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-5 -top-5 hidden h-32 w-32 rounded-full bg-[#F3DCD0]/75 blur-2xl sm:block"
              />

              <div className="relative rounded-[2rem] border border-[#E4E5DC]/90 bg-[#FFFFFF] p-2 shadow-floating sm:p-3">
                {!heroImgFailed ? (
                  <img
                    src="/images/smritiya-family-illustration.jpg"
                    alt="Original multi-generational editorial illustration of a warm, diverse family standing together — grandparents, parents, young adults, and children"
                    className="block h-auto w-full rounded-[1.5rem] object-cover object-center"
                    onError={() => setHeroImgFailed(true)}
                  />
                ) : (
                  <div className="flex aspect-[16/9] items-center justify-center rounded-[1.5rem] bg-[#EEF0E8] px-6 text-center">
                    <p className="font-editorial text-2xl text-[#304A39]">
                      Every Voice Holds a Memory.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 pr-2">
                <BotanicalSprig className="h-6 w-20 text-[#687B5A]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Calm Status & Error notices only when needed */}
      {((capabilities && !capabilities.sarvam_api_configured) || error) && (
        <div className="archive-hero space-y-3 pt-6">
          <StatusBanner capabilities={capabilities} />
          <ErrorAlert message={error} />
        </div>
      )}

      {/* 2. Deep Forest Connection Band — Emotional visual anchor */}
      <section className="band-forest relative overflow-hidden py-16 sm:py-20 lg:py-24">
        <div className="archive-hero">
          <div className="grid items-center gap-8 md:grid-cols-12 md:gap-10 lg:gap-14">
            <div className="md:col-span-5">
              {!spotImgFailed && (
                <div className="overflow-hidden rounded-[2rem] border border-[#F6F5F0]/10 bg-[#23372A] shadow-floating">
                  <img
                    src="/images/smritiya-connection-spot.jpg"
                    alt="Warm editorial illustration of a family memory journal, teacup, pressed botanical keepsake, and gentle coral sound ribbons"
                    className="block h-auto w-full object-cover"
                    onError={() => setSpotImgFailed(true)}
                  />
                </div>
              )}
            </div>

            <div className="space-y-6 md:col-span-7">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F6F5F0]/25 bg-[#FFFFFF]/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#F3DCD0]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Made for every generation
                </span>
                <h2 className="font-editorial text-3xl font-normal leading-[1.1] text-[#FFFFFF] sm:text-5xl">
                  Your people. Your memories. Always close.
                </h2>
                <p className="max-w-2xl font-sans text-base leading-relaxed text-[#EEF0E8]/85 sm:text-lg">
                  Gather Sunday stories, old letters, and familiar voices in one peaceful space — built with care so parents, grandparents, and children can revisit them naturally.
                </p>
              </div>

              <div className="grid gap-5 border-t border-[#F6F5F0]/15 pt-7 sm:grid-cols-3">
                <div className="space-y-2">
                  <ShieldCheck className="h-5 w-5 text-[#D78F77]" aria-hidden="true" />
                  <h3 className="font-sans text-sm font-semibold text-[#FFFFFF]">
                    Consent first
                  </h3>
                  <p className="font-sans text-xs leading-relaxed text-[#B7C3A9]">
                    Voices are saved only with permission, and you can remove them anytime.
                  </p>
                </div>
                <div className="space-y-2">
                  <BookOpen className="h-5 w-5 text-[#D78F77]" aria-hidden="true" />
                  <h3 className="font-sans text-sm font-semibold text-[#FFFFFF]">
                    True to your stories
                  </h3>
                  <p className="font-sans text-xs leading-relaxed text-[#B7C3A9]">
                    Conversations draw strictly from the real memories you choose to save.
                  </p>
                </div>
                <div className="space-y-2">
                  <Globe2 className="h-5 w-5 text-[#D78F77]" aria-hidden="true" />
                  <h3 className="font-sans text-sm font-semibold text-[#FFFFFF]">
                    In your language
                  </h3>
                  <p className="font-sans text-xs leading-relaxed text-[#B7C3A9]">
                    Designed for 22 Indian languages and English, with clear native scripts.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Family Members — Tall Editorial Portrait Arch Cards */}
      <section aria-labelledby="family-heading" className="bg-[#F6F5F0] py-16 sm:py-20">
        <div className="archive-hero space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="eyebrow-pill">Your circle</span>
              <h2 id="family-heading" className="font-editorial text-3xl text-[#28332B] sm:text-4xl">
                Family members
              </h2>
            </div>
            {companions.length > 0 && (
              <Link
                to="/companions"
                className="inline-flex items-center gap-1.5 font-sans text-sm font-semibold text-[#304A39] hover:text-[#223629]"
              >
                See everyone
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading family members">
              <div className="skeleton-stone h-72 rounded-[1.75rem]" />
              <div className="skeleton-stone h-72 rounded-[1.75rem]" />
              <div className="skeleton-stone h-72 rounded-[1.75rem]" />
            </div>
          ) : companions.length === 0 ? (
            <div className="grid items-center gap-8 rounded-[2rem] border border-[#E4E5DC] bg-[#FFFFFF] p-7 shadow-card sm:p-10 lg:grid-cols-12">
              <div className="flex justify-center lg:col-span-4">
                <div className="portrait-arch flex aspect-[4/5] w-48 flex-col items-center justify-center gap-3 border border-dashed border-[#B7C3A9] bg-gradient-to-b from-[#EEF0E8] to-[#F3DCD0]/50 p-6 text-center sm:w-56">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFFFFF] text-[#304A39] shadow-subtle">
                    <UserPlus className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <p className="font-editorial text-xl text-[#28332B]">First keepsake</p>
                  <p className="font-sans text-xs text-[#747B70]">Photo, voice &amp; favorite stories</p>
                </div>
              </div>
              <div className="space-y-4 text-center lg:col-span-8 lg:text-left">
                <h3 className="font-editorial text-3xl text-[#28332B] sm:text-4xl">
                  Start with someone special.
                </h3>
                <p className="mx-auto max-w-xl font-sans text-base leading-relaxed text-[#747B70] lg:mx-0">
                  Create a private space for a parent, grandparent, or loved one. Add a photo, a short voice recording with permission, and a favorite story to keep close.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-2 lg:justify-start">
                  <Link to="/companions/new" className="btn-primary px-7">
                    <PlusCircle className="h-5 w-5" aria-hidden="true" />
                    Add your first family member
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {companions.map((comp, idx) => {
                const status = getFriendlyVoiceStatus(comp)
                return (
                  <article
                    key={comp.id}
                    className="group flex flex-col items-center rounded-[2rem] border border-[#E4E5DC] bg-[#FFFFFF] p-6 text-center shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-[#B7C3A9] hover:shadow-floating"
                  >
                    <Link to={`/companions/${comp.id}`} className="block">
                      <PersonIdentity
                        name={comp.name}
                        photoUrl={comp.photo_url}
                        variant="arch"
                        tone={idx % 2 === 0 ? 'sage' : 'peach'}
                        size="xl"
                        className="h-36 w-28 text-4xl"
                      />
                    </Link>

                    <div className="mt-5 space-y-1.5">
                      <ArchiveLabel tone={status.tone}>{status.label}</ArchiveLabel>
                      <h3 className="pt-1 font-editorial text-3xl text-[#28332B]">
                        <Link to={`/companions/${comp.id}`} className="hover:text-[#304A39]">
                          {comp.name}
                        </Link>
                      </h3>
                      <p className="font-sans text-sm text-[#747B70]">
                        {[comp.relationship, getLanguageLabel(comp.preferred_language)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    <div className="mt-6 flex w-full items-center gap-2.5 border-t border-[#E4E5DC] pt-5">
                      <Link to={`/call/${comp.id}`} className="btn-primary flex-1 text-sm">
                        <PhoneCall className="h-4 w-4" aria-hidden="true" />
                        Talk
                      </Link>
                      <Link to={`/companions/${comp.id}`} className="btn-secondary flex-1 text-sm">
                        Profile
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. Memories Band — Full-bleed Soft Sage */}
      <section aria-labelledby="memories-heading" className="band-sage border-y border-[#E4E5DC] py-16 sm:py-20">
        <div className="archive-hero space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full border border-[#304A39]/15 bg-[#FFFFFF]/80 px-3.5 py-1 text-xs font-semibold text-[#304A39]">
                Stories &amp; keepsakes
              </span>
              <h2 id="memories-heading" className="font-editorial text-3xl text-[#28332B] sm:text-4xl">
                Saved memories
              </h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link to="/record" className="btn-primary text-sm">
                <Mic className="h-4 w-4" aria-hidden="true" />
                Record a story
              </Link>
              <Link to="/documents" className="btn-secondary text-sm">
                <FileText className="h-4 w-4" aria-hidden="true" />
                Scan a letter
              </Link>
            </div>
          </div>

          {memories.length === 0 ? (
            <div className="grid gap-6 md:grid-cols-2">
              <Link
                to="/record"
                className="group rounded-[1.75rem] border border-[#E4E5DC] bg-[#FFFFFF] p-7 shadow-card transition hover:-translate-y-0.5 hover:border-[#687B5A]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3DCD0] text-[#8E4C35]">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-editorial text-2xl text-[#28332B]">
                  Record or upload a voice story
                </h3>
                <p className="mt-2 font-sans text-sm leading-relaxed text-[#747B70]">
                  Save a favorite memory in their own voice, along with an editable transcript you can read anytime.
                </p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#304A39]">
                  Open recorder
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>

              <Link
                to="/documents"
                className="group rounded-[1.75rem] border border-[#E4E5DC] bg-[#FFFFFF] p-7 shadow-card transition hover:-translate-y-0.5 hover:border-[#687B5A]"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF0E8] text-[#304A39]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-editorial text-2xl text-[#28332B]">
                  Preserve a handwritten letter
                </h3>
                <p className="mt-2 font-sans text-sm leading-relaxed text-[#747B70]">
                  Photograph a recipe, postcard, or old family letter to review and save its text alongside the original.
                </p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#304A39]">
                  Scan a letter
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Featured newest memory */}
              <article className="flex flex-col justify-between rounded-[2rem] border border-[#E4E5DC] bg-[#FFFFFF] p-7 shadow-card sm:p-9 lg:col-span-6">
                <div className="space-y-3">
                  <ArchiveLabel tone="peach">Latest memory</ArchiveLabel>
                  <h3 className="font-editorial text-3xl text-[#28332B] sm:text-4xl">
                    <Link to={`/memories/${memories[0].id}`} className="hover:text-[#304A39]">
                      {memories[0].title}
                    </Link>
                  </h3>
                  <p className="font-sans text-xs text-[#747B70]">
                    {[memories[0].family_member_name || 'Family story', formatDate(memories[0].created_at)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {(memories[0].short_summary || memories[0].edited_transcript || memories[0].transcript) && (
                    <p className="line-clamp-4 font-sans text-sm leading-relaxed text-[#747B70]">
                      {memories[0].short_summary || memories[0].edited_transcript || memories[0].transcript}
                    </p>
                  )}
                </div>
                <div className="mt-6">
                  <Link to={`/memories/${memories[0].id}`} className="btn-secondary text-sm">
                    Open memory
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>

              {/* Stacked additional memories */}
              <div className="space-y-4 lg:col-span-6">
                {memories.slice(1, 5).map((mem) => (
                  <article
                    key={mem.id}
                    className="flex items-center justify-between gap-4 rounded-[1.5rem] border border-[#E4E5DC] bg-[#FFFFFF] px-6 py-5 shadow-subtle transition hover:border-[#687B5A]"
                  >
                    <div className="min-w-0 space-y-1">
                      <h3 className="truncate font-editorial text-2xl text-[#28332B]">
                        <Link to={`/memories/${mem.id}`} className="hover:text-[#304A39]">
                          {mem.title}
                        </Link>
                      </h3>
                      <p className="font-sans text-xs text-[#747B70]">
                        {[mem.family_member_name || 'Family story', formatDate(mem.created_at)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <Link to={`/memories/${mem.id}`} className="btn-quiet shrink-0 text-xs">
                      Read
                    </Link>
                  </article>
                ))}
                {memories.length === 1 && (
                  <Link
                    to="/vault"
                    className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-[1.5rem] border border-dashed border-[#B7C3A9] bg-[#FFFFFF]/70 p-6 text-center transition hover:bg-[#FFFFFF]"
                  >
                    <BookOpen className="h-6 w-6 text-[#687B5A]" aria-hidden="true" />
                    <p className="mt-3 font-editorial text-2xl text-[#28332B]">Explore all memories</p>
                    <p className="mt-1 font-sans text-xs text-[#747B70]">View recordings, photos &amp; personal journals</p>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. How It Works — Clean Serif Editorial Numerals */}
      <section aria-labelledby="how-heading" className="bg-[#FFFFFF] py-16 sm:py-24">
        <div className="archive-hero space-y-12">
          <div className="mx-auto max-w-xl space-y-3 text-center">
            <span className="eyebrow-pill">Simple &amp; gentle</span>
            <h2 id="how-heading" className="font-editorial text-3xl text-[#28332B] sm:text-5xl">
              How Smritiya works
            </h2>
          </div>

          <FamilySectionMark />

          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                num: '01',
                title: 'Add someone special',
                body: 'Create a private profile with their name, photo, and the language you share together.',
                bg: 'bg-[#EEF0E8]',
                numColor: 'text-[#304A39]',
              },
              {
                num: '02',
                title: 'Preserve their voice and memories',
                body: 'With clear permission, save a short voice recording alongside real family stories and photos.',
                bg: 'bg-[#F3DCD0]/65',
                numColor: 'text-[#8E4C35]',
              },
              {
                num: '03',
                title: 'Start a meaningful conversation',
                body: 'Speak or write naturally whenever you want to revisit cherished memories in a familiar voice.',
                bg: 'bg-[#F6F5F0]',
                numColor: 'text-[#304A39]',
              },
            ].map((item) => (
              <div key={item.num} className={`${item.bg} space-y-4 rounded-[2rem] border border-[#E4E5DC]/80 p-8`}>
                <span className={`block font-editorial text-5xl leading-none ${item.numColor}`}>
                  {item.num}
                </span>
                <h3 className="font-editorial text-2xl text-[#28332B]">{item.title}</h3>
                <p className="font-sans text-sm leading-relaxed text-[#747B70]">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="flex justify-center pt-2">
            <Link to="/companions/new" className="btn-coral px-8 py-3.5 text-[15px]">
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Create your family space
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
