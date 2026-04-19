import { useCallback, useEffect, useState } from 'react'

const PREFIX = 'cbp:profiles:'

function readProfiles(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload  = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export function useProfiles(username) {
  const key = username ? `${PREFIX}${username}` : null
  const [items, setItems] = useState(() => (key ? readProfiles(key) : []))

  useEffect(() => {
    setItems(key ? readProfiles(key) : [])
  }, [key])

  const persist = useCallback(
    (next) => {
      setItems(next)
      if (key) localStorage.setItem(key, JSON.stringify(next))
    },
    [key]
  )

  const addFile = useCallback(
    async (file, label) => {
      if (!key || !file) return null
      const entry = {
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        label: label || defaultLabel(),
        dataUrl: await fileToDataURL(file),
        mimeType: file.type || 'image/jpeg',
        uploadedAt: Date.now(),
      }
      const next = [...readProfiles(key), entry]
      persist(next)
      return entry
    },
    [key, persist]
  )

  const removeItem = useCallback(
    (id) => {
      persist(items.filter((i) => i.id !== id))
    },
    [items, persist]
  )

  return { items, addFile, removeItem }
}

function defaultLabel() {
  const d = new Date()
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
