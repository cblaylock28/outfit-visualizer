import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useState } from 'react'
import Step1Person from '../components/Step1Person'

function Wrapper({ onNext = vi.fn() }) {
  const [personImage, setPersonImage] = useState(null)
  return <Step1Person personImage={personImage} setPersonImage={setPersonImage} onNext={onNext} />
}

function makeImageFile(name = 'photo.jpg', type = 'image/jpeg') {
  return new File(['(binary)'], name, { type })
}

describe('Step1Person', () => {
  it('renders the heading', () => {
    render(<Wrapper />)
    expect(screen.getByText('Your Photo')).toBeInTheDocument()
  })

  it('Next button is disabled when no image is selected', () => {
    render(<Wrapper />)
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })

  it('shows upload zone before image is selected', () => {
    render(<Wrapper />)
    expect(screen.getByText(/click or drag your photo here/i)).toBeInTheDocument()
  })

  it('shows preview and clear button after file selected', async () => {
    render(<Wrapper />)
    const input = document.querySelector('input[type="file"]')
    const file = makeImageFile()

    await userEvent.upload(input, file)

    expect(screen.getByRole('img', { name: /your selected photo/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /clear selection/i })).toBeInTheDocument()
  })

  it('Next button becomes enabled after image upload', async () => {
    render(<Wrapper />)
    const input = document.querySelector('input[type="file"]')

    await userEvent.upload(input, makeImageFile())

    expect(screen.getByRole('button', { name: /next/i })).not.toBeDisabled()
  })

  it('calls onNext when Next button is clicked', async () => {
    const onNext = vi.fn()
    render(<Wrapper onNext={onNext} />)
    const input = document.querySelector('input[type="file"]')

    await userEvent.upload(input, makeImageFile())
    await userEvent.click(screen.getByRole('button', { name: /next/i }))

    expect(onNext).toHaveBeenCalledOnce()
  })

  it('removes image and disables Next when Clear selection clicked', async () => {
    render(<Wrapper />)
    const input = document.querySelector('input[type="file"]')

    await userEvent.upload(input, makeImageFile())
    await userEvent.click(screen.getByRole('button', { name: /clear selection/i }))

    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
    expect(screen.getByText(/click or drag your photo here/i)).toBeInTheDocument()
  })

  it('shows privacy notice', () => {
    render(<Wrapper />)
    expect(screen.getByText(/never stored/i)).toBeInTheDocument()
  })

  it('ignores non-image files', async () => {
    render(<Wrapper />)
    const input = document.querySelector('input[type="file"]')
    const txtFile = new File(['data'], 'doc.txt', { type: 'text/plain' })

    await userEvent.upload(input, txtFile)

    // Next button should still be disabled
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
  })
})
