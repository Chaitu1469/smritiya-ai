import {
  ALL_23_LANGUAGES,
  STT_LANGUAGE_OPTIONS,
  getLanguageLabel,
  getLanguageOption,
  getLanguageTierBadge,
  type LanguageOption,
} from '../lib/languages'

interface LanguagePickerProps {
  id: string
  label: string
  value: string
  onChange: (code: string) => void
  scope?: 'all23' | 'stt' | 'cloning' | 'full11'
  showLimitation?: boolean
  className?: string
  disabled?: boolean
}

export function LanguagePicker({
  id,
  label,
  value,
  onChange,
  scope = 'all23',
  showLimitation = true,
  className = '',
  disabled = false,
}: LanguagePickerProps) {
  const options: LanguageOption[] =
    scope === 'stt'
      ? STT_LANGUAGE_OPTIONS
      : scope === 'cloning'
        ? ALL_23_LANGUAGES.filter((l) => l.supportsCloning)
        : scope === 'full11'
          ? ALL_23_LANGUAGES.filter((l) => l.supportsBulbul)
          : ALL_23_LANGUAGES

  const selected = getLanguageOption(value)

  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select
        id={id}
        name={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="input-field"
      >
        {options.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.code === 'unknown'
              ? 'Auto-Detect Language (Saaras v4)'
              : `${getLanguageLabel(opt.code)}${opt.availabilityTier === 'full' ? '' : opt.availabilityTier === 'limited' ? ' — Clone + assisted LLM' : ' — STT/Translate only'}`}
          </option>
        ))}
      </select>
      {showLimitation && selected && selected.limitations && (
        <p className="mt-1 font-sans text-[11px] leading-snug text-[#8E4C35]">
          {getLanguageTierBadge(selected)}: {selected.limitations}
        </p>
      )}
    </div>
  )
}
