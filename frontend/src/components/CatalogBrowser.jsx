import { useEffect, useState, useCallback } from 'react'

const PAGE_SIZE = 24

export default function CatalogBrowser({ selectedIds, onToggle, maxRemaining }) {
  const [seeded, setSeeded]       = useState(null)   // null = loading
  const [filters, setFilters]     = useState({})
  const [active, setActive]       = useState({ master_category: '', article_type: '', gender: '', usage: '', search: '' })
  const [items, setItems]         = useState([])
  const [total, setTotal]         = useState(0)
  const [offset, setOffset]       = useState(0)
  const [loading, setLoading]     = useState(false)

  // Check if catalog has been seeded
  useEffect(() => {
    fetch('/api/catalog/status')
      .then(r => r.json())
      .then(d => setSeeded(d.seeded))
      .catch(() => setSeeded(false))
  }, [])

  // Load filter options once seeded
  useEffect(() => {
    if (!seeded) return
    fetch('/api/catalog/filters')
      .then(r => r.json())
      .then(setFilters)
      .catch(() => {})
  }, [seeded])

  const fetchItems = useCallback((newOffset = 0) => {
    setLoading(true)
    const params = new URLSearchParams({
      ...active,
      limit: PAGE_SIZE,
      offset: newOffset,
    })
    fetch(`/api/catalog/items?${params}`)
      .then(r => r.json())
      .then(d => {
        setItems(prev => newOffset === 0 ? d.items : [...prev, ...d.items])
        setTotal(d.total)
        setOffset(newOffset)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active])

  // Refetch when filters change
  useEffect(() => {
    if (!seeded) return
    fetchItems(0)
  }, [seeded, fetchItems])

  const setFilter = (key, val) =>
    setActive(prev => ({ ...prev, [key]: prev[key] === val ? '' : val }))

  const loadMore = () => fetchItems(offset + PAGE_SIZE)

  // ── Not seeded ───────────────────────────────────────────────────────
  if (seeded === null) {
    return <p style={{ color: 'var(--text-2)', padding: '1rem 0' }}>Checking catalog…</p>
  }

  if (!seeded) {
    return (
      <div className="banner banner-info" role="status">
        <span aria-hidden="true">📦</span>
        <div>
          <strong>Catalog not seeded yet.</strong> Run this once from your backend directory:
          <pre style={{ marginTop: '.5rem', background: '#1e1b4b', color: '#e0e7ff', padding: '.6rem .9rem', borderRadius: '6px', fontSize: '.8rem', overflowX: 'auto' }}>
            python -m scripts.seed_catalog
          </pre>
          Then refresh this page. You'll only need to do this once.
        </div>
      </div>
    )
  }

  // ── Seeded ───────────────────────────────────────────────────────────
  return (
    <div className="catalog-browser">

      {/* Search */}
      <input
        className="catalog-search"
        type="search"
        placeholder="Search by name…"
        value={active.search}
        onChange={e => setActive(prev => ({ ...prev, search: e.target.value }))}
        aria-label="Search catalog by product name"
      />

      {/* Filter rows */}
      {[
        { label: 'Category',  key: 'master_category', opts: filters.master_categories || [] },
        { label: 'Type',      key: 'article_type',    opts: (filters.article_types || []).slice(0, 20) },
        { label: 'Gender',    key: 'gender',           opts: filters.genders || [] },
        { label: 'Occasion',  key: 'usage',            opts: filters.usages || [] },
      ].map(({ label, key, opts }) => (
        <div key={key} className="catalog-filter-row">
          <span className="catalog-filter-label">{label}:</span>
          <div className="pill-group" style={{ flex: 1 }}>
            {opts.map(opt => (
              <div key={opt} className="pill-option">
                <input
                  type="radio"
                  id={`cf-${key}-${opt}`}
                  name={`cf-${key}`}
                  checked={active[key] === opt}
                  onChange={() => setFilter(key, opt)}
                />
                <label htmlFor={`cf-${key}-${opt}`}>{opt}</label>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Results header */}
      <p className="catalog-count">
        {loading && items.length === 0
          ? 'Loading…'
          : `${total.toLocaleString()} items${active.master_category ? ` in ${active.master_category}` : ''}`
        }
        {selectedIds.size > 0 && (
          <span style={{ marginLeft: '.75rem', color: 'var(--brand)', fontWeight: 600 }}>
            · {selectedIds.size} selected
          </span>
        )}
      </p>

      {/* Grid */}
      <div className="catalog-grid" role="list" aria-label="Catalog clothing items">
        {items.map(item => {
          const selected = selectedIds.has(item.product_id)
          const atMax = !selected && maxRemaining <= 0
          return (
            <button
              key={item.product_id}
              role="listitem"
              className={`catalog-item ${selected ? 'selected' : ''} ${atMax ? 'at-max' : ''}`}
              onClick={() => !atMax && onToggle(item)}
              aria-pressed={selected}
              aria-label={`${selected ? 'Remove' : 'Add'} ${item.name}`}
              title={atMax ? 'Remove an item to add more' : item.name}
            >
              <img
                src={`/api/catalog/items/${item.product_id}/image`}
                alt={item.name}
                loading="lazy"
                className="catalog-item-img"
              />
              {selected && (
                <div className="catalog-checkmark" aria-hidden="true">✓</div>
              )}
              <div className="catalog-item-label">
                <span className="catalog-item-type">{item.article_type}</span>
                <span className="catalog-item-name">{item.name}</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Load more */}
      {items.length < total && (
        <div style={{ textAlign: 'center', marginTop: '1rem' }}>
          <button
            className="btn btn-ghost"
            onClick={loadMore}
            disabled={loading}
          >
            {loading ? 'Loading…' : `Load more (${total - items.length} remaining)`}
          </button>
        </div>
      )}

      {!loading && items.length === 0 && (
        <p style={{ color: 'var(--text-2)', textAlign: 'center', padding: '2rem' }}>
          No items match these filters.
        </p>
      )}
    </div>
  )
}
