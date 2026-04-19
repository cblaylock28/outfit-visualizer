function downloadImage(b64, mime, name) {
  const link = document.createElement('a')
  link.href = `data:${mime};base64,${b64}`
  link.download = name
  link.click()
}

function OutfitCard({ outfit }) {
  const { name, items_used, styling_notes, image_data, image_mime, has_image, error, index, caption } = outfit

  return (
    <article className="outfit-card">
      {/* Image area */}
      {has_image ? (
        <img
          className="outfit-card-image"
          src={`data:${image_mime};base64,${image_data}`}
          alt={`AI-generated visualization for outfit: ${name}`}
        />
      ) : (
        <div className="outfit-card-placeholder" aria-label="Image unavailable">
          <span style={{ fontSize: '2.5rem' }}>👗</span>
          <span>Image unavailable</span>
          {error && <span style={{ fontSize: '.72rem', color: 'var(--error)' }}>{error}</span>}
        </div>
      )}

      {/* Info */}
      <div className="outfit-card-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', marginBottom: '.35rem' }}>
          <span
            style={{
              background: 'var(--brand)',
              color: 'white',
              borderRadius: '100px',
              padding: '.1rem .5rem',
              fontSize: '.72rem',
              fontWeight: 700,
            }}
          >
            #{index}
          </span>
          <h3 className="outfit-card-name" style={{ margin: 0 }}>{name}</h3>
        </div>

        {items_used?.length > 0 && (
          <ul className="outfit-card-items" aria-label="Clothing items used">
            {items_used.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}

        {styling_notes && (
          <div className="outfit-card-styling" aria-label="Styling tip">
            💡 {styling_notes}
          </div>
        )}
      </div>

      {/* Actions */}
      {has_image && (
        <div className="outfit-card-actions">
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => downloadImage(image_data, image_mime, `outfit-${index}-${name.replace(/\s+/g, '-').toLowerCase()}.png`)}
            aria-label={`Download image for ${name}`}
          >
            ↓ Save
          </button>
        </div>
      )}
    </article>
  )
}

export default function Step4Results({ outfits, onReset }) {
  const hasAnyImage = outfits.some(o => o.has_image)

  return (
    <div>
      <div className="results-header">
        <h2 className="step-title" style={{ fontSize: '1.5rem' }}>
          Your 3 Outfit Ideas ✦
        </h2>
        <p className="step-desc" style={{ margin: 0 }}>
          Based on your wardrobe and style preferences — all looks use your actual clothing items.
        </p>
      </div>

      <div className="banner banner-info" role="note" style={{ marginBottom: '1.5rem' }}>
        <span aria-hidden="true">ℹ️</span>
        <span>
          These are AI-generated <strong>outfit illustrations</strong> guided by your real clothing descriptions.
          They represent styling concepts, not pixel-perfect composites of your garments.
        </span>
      </div>

      {outfits.length === 0 ? (
        <p style={{ textAlign: 'center', color: 'var(--text-2)', padding: '2rem' }}>
          No outfits were returned. Please try again.
        </p>
      ) : (
        <div className="results-grid" role="list" aria-label="Generated outfit options">
          {outfits.map((outfit) => (
            <div key={outfit.index} role="listitem">
              <OutfitCard outfit={outfit} />
            </div>
          ))}
        </div>
      )}

      <div className="nav-row" style={{ justifyContent: 'center', marginTop: '2rem' }}>
        <button className="btn btn-primary btn-lg" onClick={onReset}>
          ↺ Start Over
        </button>
      </div>
    </div>
  )
}
