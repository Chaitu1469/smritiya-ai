import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, CheckCircle2, FileAudio, Lock, Plus, ScrollText, Trash2 } from 'lucide-react'
import {
  createLegacyMessage,
  deleteLegacyMessage,
  fetchCompanions,
  fetchLegacyMessages,
  updateLegacyMessage,
} from '../lib/api'
import type { Companion, LegacyMessage } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ErrorAlert } from '../components/StatusBanner'
import { ArchiveLabel } from '../components/archive/ArchiveLabel'

export function LegacyPage() {
  const [companions, setCompanions] = useState<Companion[]>([])
  const [messages, setMessages] = useState<LegacyMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [companionId, setCompanionId] = useState('')
  const [creatorName, setCreatorName] = useState('')
  const [title, setTitle] = useState('')
  const [milestoneType, setMilestoneType] = useState('birthday')
  const [recipientName, setRecipientName] = useState('')
  const [recipientRelationship, setRecipientRelationship] = useState('')
  const [deliveryCondition, setDeliveryCondition] = useState('Open on milestone day')
  const [unlockDate, setUnlockDate] = useState('')
  const [messageText, setMessageText] = useState('')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [consentConfirmed, setConsentConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)

  const loadAll = async () => {
    setLoading(true)
    setError('')
    try {
      const [comps, msgs] = await Promise.all([fetchCompanions(), fetchLegacyMessages()])
      setCompanions(comps)
      setMessages(msgs)
      if (comps[0] && !companionId) {
        setCompanionId(comps[0].id)
        setCreatorName(comps[0].name)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved legacy messages.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!companionId) {
      setError('Create a family companion profile first before authoring legacy messages.')
      return
    }
    if (!consentConfirmed) {
      setError('Confirm explicit creator authorization and delivery rules first.')
      return
    }
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('companion_id', companionId)
      fd.append('creator_name', creatorName.trim())
      fd.append('title', title.trim())
      fd.append('milestone_type', milestoneType)
      fd.append('recipient_name', recipientName.trim())
      fd.append('recipient_relationship', recipientRelationship.trim())
      fd.append('message_text', messageText.trim())
      fd.append('delivery_condition', deliveryCondition.trim())
      fd.append('scheduled_unlock_at', unlockDate.trim())
      fd.append('consent_confirmed', 'true')
      if (audioFile) {
        fd.append('audio_file', audioFile)
      }

      const created = await createLegacyMessage(fd)
      setMessages((prev) => [created, ...prev])
      setTitle('')
      setRecipientName('')
      setRecipientRelationship('')
      setMessageText('')
      setUnlockDate('')
      setAudioFile(null)
      setConsentConfirmed(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save legacy message.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleDelivered = async (msg: LegacyMessage) => {
    const updated = await updateLegacyMessage(msg.id, { is_delivered: !msg.is_delivered })
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? updated : m)))
  }

  const handleRevoke = async (msg: LegacyMessage) => {
    if (!window.confirm(`Permanently revoke and delete legacy message "${msg.title}"?`)) return
    await deleteLegacyMessage(msg.id)
    setMessages((prev) => prev.filter((m) => m.id !== msg.id))
  }

  return (
    <div className="pb-16">
      <section className="border-b border-[#243047] bg-[#080B12] pb-9 pt-8 sm:pb-11 sm:pt-10">
        <div className="studio-container space-y-2.5">
          <ArchiveLabel tone="accent">Consent-Locked Future Keepsakes</ArchiveLabel>
          <h1 className="font-display text-3xl font-bold text-[#F4F6FC] sm:text-4xl">
            Saved Milestone Messages
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-[#9AA7BA]">
            Preserve personal voice messages and blessings for birthdays, weddings, graduations, and milestones under explicit release permissions.
          </p>
        </div>
      </section>

      <div className="studio-container mt-8 grid gap-8 lg:grid-cols-12">
        <form onSubmit={handleSubmit} className="surface-card space-y-4 p-6 lg:col-span-5 sm:p-7">
          <h2 className="border-b border-[#243047] pb-2.5 font-display text-xl font-semibold text-[#F4F6FC]">
            Seal New Milestone Message
          </h2>

          {companions.length === 0 ? (
            <p className="text-xs text-[#9AA7BA]">
              No family profiles found yet. <Link to="/companions/new" className="font-semibold text-[#46D9C6] underline">Create a profile first</Link>.
            </p>
          ) : (
            <div>
              <label htmlFor="leg-comp" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Companion Profile</label>
              <select
                id="leg-comp"
                value={companionId}
                onChange={(e) => {
                  const id = e.target.value
                  setCompanionId(id)
                  const matched = companions.find((c) => c.id === id)
                  if (matched) setCreatorName(matched.name)
                }}
                className="input-field"
              >
                {companions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.relationship || 'Family'})</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="leg-creator" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Creator Name</label>
              <input id="leg-creator" type="text" value={creatorName} onChange={(e) => setCreatorName(e.target.value)} className="input-field" />
            </div>
            <div>
              <label htmlFor="leg-milestone" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Occasion</label>
              <select id="leg-milestone" value={milestoneType} onChange={(e) => setMilestoneType(e.target.value)} className="input-field">
                <option value="birthday">Birthday</option>
                <option value="wedding">Wedding</option>
                <option value="graduation">Graduation</option>
                <option value="anniversary">Anniversary</option>
                <option value="milestone">Family Milestone</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="leg-title" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Message Title</label>
            <input id="leg-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Blessing for Your Wedding Morning" className="input-field" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="leg-recip" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Intended Recipient</label>
              <input id="leg-recip" type="text" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="e.g., Ananya" className="input-field" />
            </div>
            <div>
              <label htmlFor="leg-rel" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Relationship</label>
              <input id="leg-rel" type="text" value={recipientRelationship} onChange={(e) => setRecipientRelationship(e.target.value)} placeholder="e.g., Granddaughter" className="input-field" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="leg-cond" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Delivery Rule</label>
              <input id="leg-cond" type="text" value={deliveryCondition} onChange={(e) => setDeliveryCondition(e.target.value)} className="input-field" />
            </div>
            <div>
              <label htmlFor="leg-date" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Unlock Date</label>
              <input id="leg-date" type="date" value={unlockDate} onChange={(e) => setUnlockDate(e.target.value)} className="input-field" />
            </div>
          </div>

          <div>
            <label htmlFor="leg-body" className="mb-1 block font-mono-data text-xs uppercase tracking-[0.12em] text-[#9AA7BA]">Written Message</label>
            <textarea id="leg-body" rows={4} value={messageText} onChange={(e) => setMessageText(e.target.value)} placeholder="Write heartfelt blessings or memories..." className="input-field" />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-dashed border-[#243047] bg-[#0D1220] p-3 text-xs text-[#9AA7BA] hover:border-[#8B7CFF]">
            <FileAudio className="h-4 w-4 text-[#46D9C6]" aria-hidden="true" />
            <span className="flex-1 truncate">{audioFile ? audioFile.name : 'Attach original voice recording (optional)'}</span>
            <input type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)} className="sr-only" />
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-[#243047] bg-[#0D1220] p-3 text-xs text-[#9AA7BA]">
            <input type="checkbox" checked={consentConfirmed} onChange={(e) => setConsentConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4" />
            <span>I confirm explicit authorization to preserve and release this milestone message strictly under the specified recipient condition.</span>
          </label>

          <ErrorAlert message={error} />

          <button type="submit" disabled={saving || companions.length === 0} className="btn-primary w-full">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Preserving Message...' : 'Seal Legacy Message'}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-7">
          <h2 className="font-display text-2xl font-semibold text-[#F4F6FC]">
            Sealed Keepsakes ({messages.length})
          </h2>

          {loading ? (
            <div className="surface-card p-6" role="status"><div className="skeleton-dark h-6 w-1/3 rounded" /></div>
          ) : messages.length === 0 ? (
            <div className="surface-card p-9 text-center text-sm text-[#9AA7BA]">
              <ScrollText className="mx-auto mb-2 h-6 w-6 text-[#8B7CFF]" aria-hidden="true" />
              No legacy messages sealed yet. Create a birthday, wedding, graduation, or family milestone message on the left.
            </div>
          ) : (
            messages.map((m) => (
              <article key={m.id} className="surface-card space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#243047] pb-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-2">
                      <ArchiveLabel tone="accent">{m.milestone_type}</ArchiveLabel>
                      <ArchiveLabel tone={m.is_delivered ? 'emerald' : 'muted'}>
                        {m.is_delivered ? 'Released' : 'Sealed · Conditional'}
                      </ArchiveLabel>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#F4F6FC]">{m.title}</h3>
                    <p className="text-xs text-[#9AA7BA]">
                      From <strong className="text-[#F4F6FC]">{m.creator_name}</strong> → For <strong className="text-[#F4F6FC]">{m.recipient_name}</strong>{' '}
                      {m.recipient_relationship ? `(${m.recipient_relationship})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevoke(m)}
                    className="btn-danger px-3 text-xs"
                    aria-label={`Revoke ${m.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {m.message_text && (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#9AA7BA]">
                    {m.message_text}
                  </p>
                )}

                {m.audio_url && (
                  <AudioWaveformPlayer src={m.audio_url} title={`Legacy Voice Blessing (${m.creator_name})`} />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#243047] pt-3 text-xs text-[#9AA7BA]">
                  <span className="inline-flex items-center gap-1.5 font-mono-data">
                    <Lock className="h-3.5 w-3.5 text-[#46D9C6]" aria-hidden="true" />
                    {m.delivery_condition}
                    {m.scheduled_unlock_at ? (
                      <span className="ml-2 inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> {m.scheduled_unlock_at}
                      </span>
                    ) : null}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleToggleDelivered(m)}
                    className="btn-outline px-3 py-1.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#4DD4A5]" aria-hidden="true" />
                    {m.is_delivered ? 'Mark Sealed Again' : 'Mark Released'}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
