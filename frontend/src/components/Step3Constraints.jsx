const STYLES = [
  { value: 'casual', label: '😎 Casual' },
  { value: 'streetwear', label: '🧢 Streetwear' },
  { value: 'minimalist', label: '⬜ Minimalist' },
  { value: 'business-casual', label: '💼 Business Casual' },
  { value: 'formal', label: '🎩 Formal' },
  { value: 'bohemian', label: '🌸 Bohemian' },
  { value: 'athleisure', label: '🏃 Athleisure' },
]

const WEATHERS = [
  { value: 'cold', label: '🧊 Cold (<10 °C)' },
  { value: 'cool', label: '🌤 Cool (10–18 °C)' },
  { value: 'mild', label: '☀️ Mild (18–24 °C)' },
  { value: 'hot', label: '🔥 Hot (>24 °C)' },
  { value: 'rainy', label: '🌧 Rainy' },
]

const TIMES = [
  { value: 'morning', label: '🌅 Morning' },
  { value: 'afternoon', label: '☀️ Afternoon' },
  { value: 'evening', label: '🌆 Evening' },
  { value: 'night', label: '🌙 Night' },
]

const OCCASIONS = [
  { value: 'everyday', label: '🏠 Everyday' },
  { value: 'work', label: '💻 Work' },
  { value: 'date', label: '❤️ Date' },
  { value: 'gym', label: '🏋️ Gym' },
  { value: 'travel', label: '✈️ Travel' },
  { value: 'party', label: '🎉 Party' },
  { value: 'outdoors', label: '🌿 Outdoors' },
]

function PillGroup({ name, options, value, onChange }) {
  return (
    <div className="pill-group" role="radiogroup" aria-label={name}>
      {options.map(opt => (
        <div key={opt.value} className="pill-option">
          <input
            type="radio"
            id={`${name}-${opt.value}`}
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
          />
          <label htmlFor={`${name}-${opt.value}`}>{opt.label}</label>
        </div>
      ))}
    </div>
  )
}

export default function Step3Constraints({
  constraints,
  setConstraints,
  onBack,
  onGenerate,
  loading,
  error,
}) {
  const set = (key) => (val) => setConstraints(c => ({ ...c, [key]: val }))

  return (
    <div>
      <h2 className="step-title">Style Settings</h2>
      <p className="step-desc">
        Tell the AI what you're dressing for. It will pick from your wardrobe to match these constraints.
      </p>

      <div className="field">
        <label className="field-label" id="style-label">Style</label>
        <PillGroup name="style" options={STYLES} value={constraints.style} onChange={set('style')} />
      </div>

      <div className="field">
        <label className="field-label" id="weather-label">Weather</label>
        <PillGroup name="weather" options={WEATHERS} value={constraints.weather} onChange={set('weather')} />
      </div>

      <div className="field">
        <label className="field-label" id="time-label">Time of Day</label>
        <PillGroup name="time_of_day" options={TIMES} value={constraints.time_of_day} onChange={set('time_of_day')} />
      </div>

      <div className="field">
        <label className="field-label" id="occasion-label">Occasion</label>
        <PillGroup name="occasion" options={OCCASIONS} value={constraints.occasion} onChange={set('occasion')} />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="notes-input">
          Additional Notes <span style={{ fontWeight: 400, color: 'var(--text-2)' }}>(optional)</span>
        </label>
        <textarea
          id="notes-input"
          className="field-input"
          placeholder="e.g. no shorts, prefer layers, avoid bright colors…"
          value={constraints.notes}
          onChange={e => set('notes')(e.target.value)}
          maxLength={300}
        />
      </div>

      {error && (
        <div className="banner banner-error" role="alert">
          <span aria-hidden="true">⚠️</span>
          <span><strong>Error:</strong> {error}</span>
        </div>
      )}

      {loading && (
        <div className="loading-overlay" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="loading-text">Generating your outfits…</p>
          <p className="loading-sub">
            Analyzing your wardrobe → planning 3 looks → generating images.
            This may take 20–60 seconds.
          </p>
        </div>
      )}

      {!loading && (
        <div className="nav-row">
          <button className="btn btn-ghost" onClick={onBack}>← Back</button>
          <button
            className="btn btn-primary btn-lg"
            onClick={onGenerate}
            style={{ background: 'linear-gradient(135deg, var(--brand-dark), var(--brand))' }}
          >
            ✦ Generate Outfits
          </button>
        </div>
      )}
    </div>
  )
}
