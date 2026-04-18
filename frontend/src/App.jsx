import { useState } from 'react'
import Step1Person from './components/Step1Person.jsx'
import Step2Closet from './components/Step2Closet.jsx'
import Step3Constraints from './components/Step3Constraints.jsx'
import Step4Results from './components/Step4Results.jsx'
import Stepper from './components/Stepper.jsx'
import './App.css'

const STEPS = ['Your Photo', 'Your Closet', 'Style Settings', 'Outfits']

const DEFAULT_CONSTRAINTS = {
  style: 'casual',
  weather: 'mild',
  time_of_day: 'afternoon',
  occasion: 'everyday',
  notes: '',
}

export default function App() {
  const [step, setStep] = useState(0)
  const [personImage, setPersonImage] = useState(null)      // { file, preview }
  const [clothingItems, setClothingItems] = useState([])    // [{ id, file, preview }]  — uploaded
  const [catalogItems, setCatalogItems] = useState([])      // [{ product_id, name, … }] — from catalog
  const [constraints, setConstraints] = useState(DEFAULT_CONSTRAINTS)
  const [outfits, setOutfits] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const goNext = () => setStep(s => Math.min(s + 1, STEPS.length - 1))
  const goBack = () => setStep(s => Math.max(s - 1, 0))

  const handleGenerate = async () => {
    setLoading(true)
    setError(null)

    try {
      const form = new FormData()
      form.append('person_image', personImage.file)
      clothingItems.forEach(item => form.append('clothing_images', item.file))
      if (catalogItems.length > 0) {
        form.append('catalog_item_ids', catalogItems.map(i => i.product_id).join(','))
      }
      Object.entries(constraints).forEach(([k, v]) => form.append(k, v))

      const res = await fetch('/api/outfits/generate', { method: 'POST', body: form })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || `Server error ${res.status}`)
      }

      const data = await res.json()
      setOutfits(data.outfits || [])
      setStep(3)
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setStep(0)
    setPersonImage(null)
    setClothingItems([])
    setCatalogItems([])
    setConstraints(DEFAULT_CONSTRAINTS)
    setOutfits([])
    setError(null)
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-icon" aria-hidden="true">✦</span>
            <span className="logo-text">OutfitAI</span>
          </div>
          <p className="header-tagline">AI-powered outfit visualization from your own wardrobe</p>
        </div>
      </header>

      <main className="app-main">
        <Stepper steps={STEPS} current={step} />

        <div className="step-card">
          {step === 0 && (
            <Step1Person
              personImage={personImage}
              setPersonImage={setPersonImage}
              onNext={goNext}
            />
          )}
          {step === 1 && (
            <Step2Closet
              clothingItems={clothingItems}
              setClothingItems={setClothingItems}
              catalogItems={catalogItems}
              setCatalogItems={setCatalogItems}
              onBack={goBack}
              onNext={goNext}
            />
          )}
          {step === 2 && (
            <Step3Constraints
              constraints={constraints}
              setConstraints={setConstraints}
              onBack={goBack}
              onGenerate={handleGenerate}
              loading={loading}
              error={error}
            />
          )}
          {step === 3 && (
            <Step4Results
              outfits={outfits}
              onReset={handleReset}
            />
          )}
        </div>
      </main>

      <footer className="app-footer">
        <p>
          Photos are processed in-memory and never stored. &nbsp;
          <strong>No data is retained after your session.</strong>
        </p>
      </footer>
    </div>
  )
}
