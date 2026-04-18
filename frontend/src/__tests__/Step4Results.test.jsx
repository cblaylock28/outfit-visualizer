import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import Step4Results from '../components/Step4Results'

const BASE64_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function makeOutfit(overrides = {}) {
  return {
    index: 1,
    name: 'Weekend Look',
    items_used: ['Item 1: white tee', 'Item 2: navy chinos'],
    styling_notes: 'Tuck the shirt in.',
    image_data: BASE64_PNG,
    image_mime: 'image/png',
    has_image: true,
    caption: 'Weekend Look',
    error: null,
    ...overrides,
  }
}

describe('Step4Results', () => {
  it('renders heading', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    expect(screen.getByText(/your 3 outfit ideas/i)).toBeInTheDocument()
  })

  it('renders all outfit cards', () => {
    const outfits = [
      makeOutfit({ index: 1, name: 'Look A' }),
      makeOutfit({ index: 2, name: 'Look B' }),
      makeOutfit({ index: 3, name: 'Look C' }),
    ]
    render(<Step4Results outfits={outfits} onReset={vi.fn()} />)
    expect(screen.getByText('Look A')).toBeInTheDocument()
    expect(screen.getByText('Look B')).toBeInTheDocument()
    expect(screen.getByText('Look C')).toBeInTheDocument()
  })

  it('renders outfit image when has_image is true', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    const img = screen.getByRole('img', { name: /weekend look/i })
    expect(img).toBeInTheDocument()
    expect(img.src).toContain('data:image/png;base64')
  })

  it('shows placeholder when has_image is false', () => {
    const outfit = makeOutfit({ has_image: false, image_data: null })
    render(<Step4Results outfits={[outfit]} onReset={vi.fn()} />)
    expect(screen.getByText(/image unavailable/i)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /ai-generated/i })).not.toBeInTheDocument()
  })

  it('shows error message in placeholder when error is set', () => {
    const outfit = makeOutfit({ has_image: false, image_data: null, error: 'quota exceeded' })
    render(<Step4Results outfits={[outfit]} onReset={vi.fn()} />)
    expect(screen.getByText(/quota exceeded/i)).toBeInTheDocument()
  })

  it('renders items_used list', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    expect(screen.getByText('Item 1: white tee')).toBeInTheDocument()
    expect(screen.getByText('Item 2: navy chinos')).toBeInTheDocument()
  })

  it('renders styling notes', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    expect(screen.getByText(/tuck the shirt in/i)).toBeInTheDocument()
  })

  it('shows outfit index badge', () => {
    render(<Step4Results outfits={[makeOutfit({ index: 2 })]} onReset={vi.fn()} />)
    expect(screen.getByText('#2')).toBeInTheDocument()
  })

  it('shows Save button when image exists', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    // aria-label is "Download image for <name>"
    expect(screen.getByRole('button', { name: /download image for/i })).toBeInTheDocument()
  })

  it('hides Save button when no image', () => {
    const outfit = makeOutfit({ has_image: false, image_data: null })
    render(<Step4Results outfits={[outfit]} onReset={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /download image for/i })).not.toBeInTheDocument()
  })

  it('Start Over button calls onReset', async () => {
    const onReset = vi.fn()
    render(<Step4Results outfits={[makeOutfit()]} onReset={onReset} />)
    await userEvent.click(screen.getByRole('button', { name: /start over/i }))
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('shows "no outfits returned" message when array is empty', () => {
    render(<Step4Results outfits={[]} onReset={vi.fn()} />)
    expect(screen.getByText(/no outfits were returned/i)).toBeInTheDocument()
  })

  it('shows AI disclaimer banner', () => {
    render(<Step4Results outfits={[makeOutfit()]} onReset={vi.fn()} />)
    expect(screen.getByText(/outfit illustrations/i)).toBeInTheDocument()
  })
})
