import { useRef, useState } from 'react'
import CatalogBrowser from './CatalogBrowser'

const MAX_ITEMS = 15
const TABS = ['My Uploads', 'Browse Catalog']

export default function Step2Closet({ clothingItems, setClothingItems, catalogItems, setCatalogItems, onBack, onNext }) {
  const fileInputRef   = useRef(null)
  const folderInputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [warning, setWarning]   = useState('')
  const [tab, setTab]           = useState(0)

  const totalCount   = clothingItems.length + catalogItems.length
  const maxRemaining = MAX_ITEMS - totalCount

  // ── Upload helpers ────────────────────────────────────────────────────
  const addFiles = (fileList) => {
    if (maxRemaining <= 0) {
      setWarning(`Maximum ${MAX_ITEMS} clothing items reached.`)
      return
    }
    const accepted = Array.from(fileList)
      .filter(f => f.type.startsWith('image/'))
      .slice(0, maxRemaining)

    if (accepted.length < fileList.length) {
      setWarning('Only image files are accepted. Some files were skipped.')
    } else {
      setWarning('')
    }

    const newItems = accepted.map(file => ({
      id: `${file.name}-${file.lastModified}-${Math.random()}`,
      file,
      preview: URL.createObjectURL(file),
    }))
    setClothingItems(prev => [...prev, ...newItems])
  }

  const handleChange = (e) => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = '' }
  const handleDrop   = (e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files) }

  const removeUpload = (id) => {
    setClothingItems(prev => {
      const item = prev.find(i => i.id === id)
      if (item) URL.revokeObjectURL(item.preview)
      return prev.filter(i => i.id !== id)
    })
    setWarning('')
  }

  // ── Catalog helpers ───────────────────────────────────────────────────
  const selectedIds = new Set(catalogItems.map(i => i.product_id))

  const toggleCatalogItem = (item) => {
    setCatalogItems(prev => {
      if (prev.some(i => i.product_id === item.product_id)) {
        return prev.filter(i => i.product_id !== item.product_id)
      }
      return [...prev, item]
    })
    setWarning('')
  }

  const removeCatalogItem = (productId) =>
    setCatalogItems(prev => prev.filter(i => i.product_id !== productId))

  const clearAll = () => {
    clothingItems.forEach(i => URL.revokeObjectURL(i.preview))
    setClothingItems([])
    setCatalogItems([])
    setWarning('')
  }

  const canProceed = totalCount > 0

  return (
    <div>
      <h2 className="step-title">Your Closet</h2>
      <p className="step-desc">
        Upload your own clothing photos, or pick items from our built-in catalog.
        Up to {MAX_ITEMS} items total.
      </p>

      {/* Tab switcher */}
      <div className="tab-row" role="tablist">
        {TABS.map((label, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={tab === i}
            className={`tab-btn ${tab === i ? 'active' : ''}`}
            onClick={() => setTab(i)}
          >
            {label}
            {i === 0 && clothingItems.length > 0 && (
              <span className="tab-badge">{clothingItems.length}</span>
            )}
            {i === 1 && catalogItems.length > 0 && (
              <span className="tab-badge">{catalogItems.length}</span>
            )}
          </button>
        ))}

        {totalCount > 0 && (
          <button className="btn btn-ghost" onClick={clearAll} style={{ marginLeft: 'auto', fontSize: '.8rem', padding: '.3rem .75rem' }}>
            Clear all
          </button>
        )}
      </div>

      {/* ── Tab 0: uploads ─── */}
      {tab === 0 && (
        <div role="tabpanel">
          <div style={{ display: 'flex', gap: '.75rem', margin: '1rem 0', flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>+ Add Images</button>
            <button className="btn btn-ghost" onClick={() => folderInputRef.current?.click()} title="Add an entire folder">📁 Add Folder</button>
          </div>

          <input ref={fileInputRef}   type="file" accept="image/*" multiple                onChange={handleChange} className="sr-only" aria-hidden="true" />
          <input ref={folderInputRef} type="file" accept="image/*" multiple webkitdirectory="" onChange={handleChange} className="sr-only" aria-hidden="true" />

          <div
            className={`upload-zone ${dragging ? 'drag-over' : ''}`}
            style={{ padding: '1.5rem' }}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            role="region"
            aria-label="Drag and drop clothing images here"
          >
            <div className="upload-icon" aria-hidden="true">👕</div>
            <p className="upload-label">Drag &amp; drop clothing images here</p>
            <p className="upload-hint">{totalCount} / {MAX_ITEMS} items · {maxRemaining} slots remaining</p>
          </div>

          {clothingItems.length > 0 && (
            <div className="preview-grid" aria-label={`${clothingItems.length} uploaded items`}>
              {clothingItems.map(item => (
                <div key={item.id} className="preview-thumb">
                  <img src={item.preview} alt={item.file.name} title={item.file.name} />
                  <button className="preview-remove" onClick={() => removeUpload(item.id)} aria-label={`Remove ${item.file.name}`}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 1: catalog ─── */}
      {tab === 1 && (
        <div role="tabpanel" style={{ marginTop: '1rem' }}>
          <CatalogBrowser
            selectedIds={selectedIds}
            onToggle={toggleCatalogItem}
            maxRemaining={maxRemaining}
          />
        </div>
      )}

      {/* Selected catalog items strip (visible in both tabs) */}
      {catalogItems.length > 0 && tab === 0 && (
        <div style={{ marginTop: '1rem' }}>
          <p style={{ fontSize: '.82rem', fontWeight: 600, color: 'var(--text-2)', marginBottom: '.5rem' }}>
            From catalog ({catalogItems.length}):
          </p>
          <div className="preview-grid">
            {catalogItems.map(item => (
              <div key={item.product_id} className="preview-thumb">
                <img src={`/api/catalog/items/${item.product_id}/image`} alt={item.name} />
                <button className="preview-remove" onClick={() => removeCatalogItem(item.product_id)} aria-label={`Remove ${item.name}`}>✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {warning && <div className="banner banner-error" role="alert">{warning}</div>}

      <div className="nav-row">
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <button className="btn btn-primary btn-lg" onClick={onNext} disabled={!canProceed} aria-disabled={!canProceed}>
          Next: Style Settings →
        </button>
      </div>
    </div>
  )
}
