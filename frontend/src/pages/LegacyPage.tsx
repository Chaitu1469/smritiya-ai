import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, CheckCircle2, FileAudio, Lock, Plus, Trash2 } from 'lucide-react'
import {
  createLegacyMessage,
  deleteLegacyMessage,
  fetchCompanions,
  fetchLegacyMessages,
  updateLegacyMessage,
} from '../lib/api'
import type { Companion, LegacyMessage } from '../types'
import { AudioWaveformPlayer } from '../components/AudioWaveformPlayer'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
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

  const [revokeTarget, setRevokeTarget] = useState<LegacyMessage | null>(null)
  const [revoking, setRevoking] = useState(false)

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
      setError(err instanceof Error ? err.message : 'Unable to load saved messages.')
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
      setError('Add a family member profile first before saving milestone letters.')
      return
    }
    if (!consentConfirmed) {
      setError('Confirm explicit authorization and delivery rules first.')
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
      if (audioFile) fd.append('audio_file', audioFile)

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
      setError(err instanceof Error ? err.message : 'Failed to save milestone message.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleDelivered = async (msg: LegacyMessage) => {
    setError('')
    try {
      const updated = await updateLegacyMessage(msg.id, { is_delivered: !msg.is_delivered })
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? updated : m)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update message delivery status.')
    }
  }

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return
    setRevoking(true)
    try {
      await deleteLegacyMessage(revokeTarget.id)
      setMessages((prev) => prev.filter((m) => m.id !== revokeTarget.id))
      setRevokeTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke message.')
    } finally {
      setRevoking(false)
    }
  }

  return (
    <div className="pb-20 pt-10 sm:pt-12">
      <div className="archive-wide space-y-8">
        <PageHeader
          eyebrow="Future Keepsakes"
          title="Saved messages"
          description="Seal personal letters and voice recordings for birthdays, weddings, and family milestones under explicit release instructions."
        />

        <div className="grid gap-10 lg:grid-cols-12">
          <form onSubmit={(e) => void handleSubmit(e)} className="paper-sheet h-fit space-y-4 p-6 lg:col-span-5 sm:p-7">
            <h2 className="border-b border-[#E4E5DC] pb-2 font-editorial text-2xl font-normal text-[#28332B]">
              Write a milestone message
            </h2>

            {companions.length === 0 ? (
              <p className="font-sans text-xs text-[#747B70]">
                No family profiles found yet.{' '}
                <Link to="/companions/new" className="font-medium text-[#304A39] underline">
                  Add a family member first
                </Link>
                .
              </p>
            ) : (
              <div>
                <label htmlFor="leg-comp" className="field-label">
                  From profile
                </label>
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
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.relationship || 'Family'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="leg-creator" className="field-label">
                  Author name
                </label>
                <input
                  id="leg-creator"
                  type="text"
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="leg-milestone" className="field-label">
                  Occasion
                </label>
                <select
                  id="leg-milestone"
                  value={milestoneType}
                  onChange={(e) => setMilestoneType(e.target.value)}
                  className="input-field"
                >
                  <option value="birthday">Birthday</option>
                  <option value="wedding">Wedding</option>
                  <option value="graduation">Graduation</option>
                  <option value="anniversary">Anniversary</option>
                  <option value="milestone">Family milestone</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="leg-title" className="field-label">
                Message title
              </label>
              <input
                id="leg-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Blessing for your wedding morning"
                className="input-field"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="leg-recip" className="field-label">
                  Intended recipient
                </label>
                <input
                  id="leg-recip"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g., Ananya"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="leg-rel" className="field-label">
                  Relationship
                </label>
                <input
                  id="leg-rel"
                  type="text"
                  value={recipientRelationship}
                  onChange={(e) => setRecipientRelationship(e.target.value)}
                  placeholder="e.g., Granddaughter"
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="leg-cond" className="field-label">
                  Release instruction
                </label>
                <input
                  id="leg-cond"
                  type="text"
                  value={deliveryCondition}
                  onChange={(e) => setDeliveryCondition(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="leg-date" className="field-label">
                  Unlock date
                </label>
                <input
                  id="leg-date"
                  type="date"
                  value={unlockDate}
                  onChange={(e) => setUnlockDate(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label htmlFor="leg-body" className="field-label">
                Written letter
              </label>
              <textarea
                id="leg-body"
                rows={4}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="Write a personal note or family blessing..."
                className="input-field"
              />
            </div>

            <label className="stone-panel flex cursor-pointer items-center gap-2.5 p-3 font-sans text-xs text-[#28332B]">
              <FileAudio className="h-4 w-4 text-[#304A39]" aria-hidden="true" />
              <span className="flex-1 truncate">
                {audioFile ? audioFile.name : 'Attach original voice recording (optional)'}
              </span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>

            <label className="flex items-start gap-2.5 font-sans text-xs text-[#28332B]">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm permission to preserve and release this keepsake only under the recipient condition above.
              </span>
            </label>

            <ErrorAlert message={error} />

            <button type="submit" disabled={saving || companions.length === 0} className="btn-primary w-full">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Seal message'}
            </button>
          </form>

          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-editorial text-2xl font-normal text-[#28332B]">
              Sealed keepsakes ({messages.length})
            </h2>

            {loading ? (
              <div className="skeleton-stone h-44" role="status" aria-label="Loading messages" />
            ) : messages.length === 0 ? (
              <EmptyState
                title="No saved milestone messages yet"
                description="Write a personal letter or voice blessing on the left for future milestones."
              />
            ) : (
              <div className="space-y-5">
                {messages.map((m) => (
                  <article key={m.id} className="paper-sheet space-y-4 p-6">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E4E5DC] pb-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-2">
                          <ArchiveLabel tone="olive">{m.milestone_type}</ArchiveLabel>
                          <ArchiveLabel tone={m.is_delivered ? 'forest' : 'brass'}>
                            {m.is_delivered ? 'Released' : 'Sealed · Conditional'}
                          </ArchiveLabel>
                        </div>
                        <h3 className="font-editorial text-2xl text-[#28332B]">{m.title}</h3>
                        <p className="font-sans text-xs text-[#747B70]">
                          From <strong className="text-[#28332B]">{m.creator_name}</strong> → For{' '}
                          <strong className="text-[#28332B]">{m.recipient_name}</strong>{' '}
                          {m.recipient_relationship ? `(${m.recipient_relationship})` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRevokeTarget(m)}
                        aria-label={`Revoke ${m.title}`}
                        className="rounded p-1.5 text-[#747B70] hover:text-[#8E3F35]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {m.message_text && (
                      <p className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[#28332B]">
                        {m.message_text}
                      </p>
                    )}

                    {m.audio_url && (
                      <AudioWaveformPlayer
                        src={m.audio_url}
                        title={`Voice blessing (${m.creator_name})`}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E5DC] pt-3 font-sans text-xs text-[#747B70]">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-[#304A39]" aria-hidden="true" />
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
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {m.is_delivered ? 'Seal again' : 'Mark released'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke milestone message"
        description={
          revokeTarget
            ? `Permanently revoke and delete "${revokeTarget.title}" from saved messages?`
            : ''
        }
        confirmLabel="Revoke message"
        busy={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void handleConfirmRevoke()}
      />
    </div>
  )
}
