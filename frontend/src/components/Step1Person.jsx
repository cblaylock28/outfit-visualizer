import { useRef, useState } from 'react'

export default function Step1Person({ personImage, setPersonImage, onNext }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return
    const preview = URL.createObjectURL(file)
    setPersonImage({ file, preview })
  }

  const handleChange = (e) => {
    if (e.target.files?.[0]) handleFile(e.target.files[0])
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files?.[0])
  }

  const handleRemove = () => {
    if (personImage) URL.revokeObjectURL(personImage.preview)
    setPersonImage(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <h2 className="step-title">Your Photo</h2>
      <p className="step-desc">
        Upload a full-body photo of yourself. This helps the AI understand your proportions
        and personal style when planning outfits.
      </p>

      {!personImage ? (
        <div
          className={`upload-zone ${dragging ? 'drag-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          aria-label="Upload your photo. Click or drag an image here."
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click() }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleChange}
            aria-hidden="true"
          />
          <div className="upload-icon" aria-hidden="true">🧍</div>
          <p className="upload-label">Click or drag your photo here</p>
          <p className="upload-hint">JPEG, PNG, or WebP · Max 10 MB · Full-body preferred</p>
        </div>
      ) : (
        <div>
          <div className="person-preview">
            <img src={personImage.preview} alt="Your uploaded photo" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
            <button className="btn btn-ghost" onClick={handleRemove} aria-label="Remove photo and upload a different one">
              ✕ Remove &amp; re-upload
            </button>
          </div>
        </div>
      )}

      <div className="banner banner-info" role="note">
        <span aria-hidden="true">🔒</span>
        Your photo is never stored — it's processed in-memory only and discarded after your outfits are generated.
      </div>

      <div className="nav-row">
        <button
          className="btn btn-primary btn-lg"
          onClick={onNext}
          disabled={!personImage}
          aria-disabled={!personImage}
        >
          Next: Add Clothes →
        </button>
      </div>
    </div>
  )
}
