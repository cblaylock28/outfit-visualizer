import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Stepper from '../components/Stepper'

const STEPS = ['Your Photo', 'Your Closet', 'Style Settings', 'Outfits']

describe('Stepper', () => {
  it('renders all step labels', () => {
    render(<Stepper steps={STEPS} current={0} />)
    STEPS.forEach(label => expect(screen.getByText(label)).toBeInTheDocument())
  })

  it('shows step numbers for future steps', () => {
    render(<Stepper steps={STEPS} current={0} />)
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('marks current step with aria-current="step"', () => {
    render(<Stepper steps={STEPS} current={1} />)
    const current = screen.getByRole('navigation').querySelector('[aria-current="step"]')
    expect(current).toBeInTheDocument()
    expect(current).toHaveTextContent('2')
  })

  it('shows checkmark for completed steps', () => {
    render(<Stepper steps={STEPS} current={2} />)
    // Steps 0 and 1 are done → show ✓
    const checks = screen.getAllByText('✓')
    expect(checks).toHaveLength(2)
  })

  it('has no checkmarks on first step', () => {
    render(<Stepper steps={STEPS} current={0} />)
    expect(screen.queryByText('✓')).not.toBeInTheDocument()
  })

  it('all steps show checkmark on last step', () => {
    render(<Stepper steps={STEPS} current={STEPS.length - 1} />)
    const checks = screen.getAllByText('✓')
    expect(checks).toHaveLength(STEPS.length - 1)
  })

  it('has accessible nav landmark', () => {
    render(<Stepper steps={STEPS} current={0} />)
    expect(screen.getByRole('navigation')).toBeInTheDocument()
  })
})
