import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import Step3Constraints from '../components/Step3Constraints'

const DEFAULT_CONSTRAINTS = {
  style: 'casual',
  weather: 'mild',
  time_of_day: 'afternoon',
  occasion: 'everyday',
  notes: '',
}

function Wrapper({ onBack = vi.fn(), onGenerate = vi.fn(), loading = false, error = null }) {
  const [constraints, setConstraints] = useState(DEFAULT_CONSTRAINTS)
  return (
    <Step3Constraints
      constraints={constraints}
      setConstraints={setConstraints}
      onBack={onBack}
      onGenerate={onGenerate}
      loading={loading}
      error={error}
    />
  )
}

describe('Step3Constraints', () => {
  it('renders heading', () => {
    render(<Wrapper />)
    expect(screen.getByText('Style Settings')).toBeInTheDocument()
  })

  it('renders all four pill groups', () => {
    render(<Wrapper />)
    // Check each group's label (the .field-label elements)
    const labels = Array.from(document.querySelectorAll('.field-label')).map(el => el.textContent)
    expect(labels.some(l => /^Style/i.test(l))).toBe(true)
    expect(labels.some(l => /^Weather/i.test(l))).toBe(true)
    expect(labels.some(l => /^Time of Day/i.test(l))).toBe(true)
    expect(labels.some(l => /^Occasion/i.test(l))).toBe(true)
  })

  it('default style pill is selected', () => {
    render(<Wrapper />)
    const casualInput = document.querySelector('input[name="style"][value="casual"]')
    expect(casualInput).toBeChecked()
  })

  it('clicking a different style pill updates selection', async () => {
    render(<Wrapper />)
    const formalLabel = screen.getByText(/Formal/i)
    await userEvent.click(formalLabel)
    const formalInput = document.querySelector('input[name="style"][value="formal"]')
    expect(formalInput).toBeChecked()
  })

  it('notes textarea accepts input', async () => {
    render(<Wrapper />)
    const textarea = screen.getByPlaceholderText(/no shorts/i)
    await userEvent.type(textarea, 'prefer earth tones')
    expect(textarea).toHaveValue('prefer earth tones')
  })

  it('Generate button is present and enabled by default', () => {
    render(<Wrapper />)
    expect(screen.getByRole('button', { name: /generate outfits/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /generate outfits/i })).not.toBeDisabled()
  })

  it('calls onGenerate when Generate button clicked', async () => {
    const onGenerate = vi.fn()
    render(<Wrapper onGenerate={onGenerate} />)
    await userEvent.click(screen.getByRole('button', { name: /generate outfits/i }))
    expect(onGenerate).toHaveBeenCalledOnce()
  })

  it('Back button calls onBack', async () => {
    const onBack = vi.fn()
    render(<Wrapper onBack={onBack} />)
    await userEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('shows loading spinner and hides buttons when loading=true', () => {
    render(<Wrapper loading={true} />)
    expect(document.querySelector('.spinner')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /generate/i })).not.toBeInTheDocument()
  })

  it('shows error banner when error prop is set', () => {
    render(<Wrapper error="API key invalid" />)
    expect(screen.getByRole('alert')).toHaveTextContent('API key invalid')
  })

  it('does not show error banner when error is null', () => {
    render(<Wrapper error={null} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('all weather options are rendered', () => {
    render(<Wrapper />)
    ;['cold', 'cool', 'mild', 'hot', 'rainy'].forEach(val => {
      expect(document.querySelector(`input[name="weather"][value="${val}"]`)).toBeInTheDocument()
    })
  })

  it('all occasion options are rendered', () => {
    render(<Wrapper />)
    ;['everyday', 'work', 'date', 'gym', 'travel', 'party', 'outdoors'].forEach(val => {
      expect(document.querySelector(`input[name="occasion"][value="${val}"]`)).toBeInTheDocument()
    })
  })
})
