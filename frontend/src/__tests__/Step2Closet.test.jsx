import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState } from 'react'
import Step2Closet from '../components/Step2Closet'

// Stub fetch so CatalogBrowser doesn't make real network calls
beforeEach(() => {
  global.fetch = vi.fn((url) => {
    if (url.includes('/status')) return Promise.resolve({ ok: true, json: () => Promise.resolve({ seeded: false }) })
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ items: [], total: 0 }) })
  })
})

function Wrapper({ onBack = vi.fn(), onNext = vi.fn() }) {
  const [items, setItems] = useState([])
  const [catalogItems, setCatalogItems] = useState([])
  return (
    <Step2Closet
      clothingItems={items}
      setClothingItems={setItems}
      catalogItems={catalogItems}
      setCatalogItems={setCatalogItems}
      onBack={onBack}
      onNext={onNext}
    />
  )
}

function makeImgFile(name = 'shirt.jpg') {
  return new File(['img-data'], name, { type: 'image/jpeg' })
}

function getUploadFileInput() {
  const inputs = document.querySelectorAll('input[type="file"]')
  return Array.from(inputs).find(i => !i.hasAttribute('webkitdirectory'))
}

describe('Step2Closet', () => {
  it('renders heading and description', () => {
    render(<Wrapper />)
    expect(screen.getByText('Your Closet')).toBeInTheDocument()
  })

  it('renders both tabs', () => {
    render(<Wrapper />)
    expect(screen.getByRole('tab', { name: /my uploads/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /browse catalog/i })).toBeInTheDocument()
  })

  it('Next button is disabled with no items', () => {
    render(<Wrapper />)
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })

  it('Next button enables after adding a file', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), makeImgFile())
    expect(screen.getByRole('button', { name: /next/i })).not.toBeDisabled()
  })

  it('shows thumbnail after upload', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), makeImgFile('tshirt.jpg'))
    const thumbs = document.querySelectorAll('.preview-thumb')
    expect(thumbs).toHaveLength(1)
  })

  it('shows remove button per thumbnail', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), makeImgFile())
    expect(screen.getByRole('button', { name: /remove/i })).toBeInTheDocument()
  })

  it('removes item when remove button clicked', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), makeImgFile())

    await userEvent.click(screen.getByRole('button', { name: /remove/i }))

    expect(document.querySelectorAll('.preview-thumb')).toHaveLength(0)
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })

  it('shows correct item count in drop zone', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), [makeImgFile('a.jpg'), makeImgFile('b.jpg')])
    expect(screen.getByText(/2 \/ 15/i)).toBeInTheDocument()
  })

  it('clears all items when Clear selection clicked', async () => {
    render(<Wrapper />)
    await userEvent.upload(getUploadFileInput(), [makeImgFile('a.jpg'), makeImgFile('b.jpg')])

    await userEvent.click(screen.getByRole('button', { name: /clear selection/i }))

    expect(document.querySelectorAll('.preview-thumb')).toHaveLength(0)
  })

  it('shows warning when non-image files are included', async () => {
    render(<Wrapper />)
    const txtFile = new File(['data'], 'doc.txt', { type: 'text/plain' })
    const imgFile = makeImgFile()
    const input = getUploadFileInput()
    Object.defineProperty(input, 'files', { value: [imgFile, txtFile], configurable: true })
    fireEvent.change(input, { target: { files: [imgFile, txtFile] } })
    expect(screen.getByText(/some files were skipped/i)).toBeInTheDocument()
  })

  it('shows warning and stops at max items', async () => {
    render(<Wrapper />)
    const files = Array.from({ length: 15 }, (_, i) => makeImgFile(`item${i}.jpg`))
    await userEvent.upload(getUploadFileInput(), files)

    await userEvent.upload(getUploadFileInput(), makeImgFile('extra.jpg'))
    expect(screen.getByText(/maximum 15 clothing items reached/i)).toBeInTheDocument()
  })

  it('folder input has webkitdirectory attribute', () => {
    render(<Wrapper />)
    const inputs = document.querySelectorAll('input[type="file"]')
    const folderInput = Array.from(inputs).find(i => i.hasAttribute('webkitdirectory'))
    expect(folderInput).toBeTruthy()
  })

  it('Back button calls onBack', async () => {
    const onBack = vi.fn()
    render(<Wrapper onBack={onBack} />)
    await userEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('Next button calls onNext when items present', async () => {
    const onNext = vi.fn()
    render(<Wrapper onNext={onNext} />)
    await userEvent.upload(getUploadFileInput(), makeImgFile())
    await userEvent.click(screen.getByRole('button', { name: /next/i }))
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('switching to catalog tab shows the catalog panel', async () => {
    render(<Wrapper />)
    await userEvent.click(screen.getByRole('tab', { name: /browse catalog/i }))
    // CatalogBrowser should render (shows "not seeded" message since fetch is stubbed)
    expect(screen.getByText(/catalog not seeded/i)).toBeInTheDocument()
  })
})
