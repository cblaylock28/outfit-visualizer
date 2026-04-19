import { useCallback, useEffect, useRef, useState } from 'react'

const DB_NAME = 'cbp-wardrobe'
const DB_VERSION = 1
const STORE = 'items'
const USERNAME_INDEX = 'by_username'

const LEGACY_PREFIX = 'cbp:wardrobe:'
const CONFIG_PREFIX = 'cbp:wardrobe-config:'
const DEFAULT_MAX_REUSES = 3

const MAX_DIMENSION = 1024
const JPEG_QUALITY = 0.85

export const WARDROBE_CATEGORIES = ['clothes', 'shoes', 'accessories']
const DEFAULT_CATEGORY = 'clothes'

const normalizeCategory = (c) =>
  WARDROBE_CATEGORIES.includes(c) ? c : DEFAULT_CATEGORY

// Kept for consumers (e.g. profile photos in Step 1) that still use data URLs.
export async function dataUrlToFile(dataUrl, filename, fallbackType = 'image/jpeg') {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  return new File([blob], filename, { type: blob.type || fallbackType })
}

// ── IndexedDB helpers ─────────────────────────────────────────────────
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' })
        store.createIndex(USERNAME_INDEX, 'username', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx(db, mode) {
  return db.transaction(STORE, mode).objectStore(STORE)
}

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function getAllForUser(username) {
  const db = await openDB()
  try {
    const store = tx(db, 'readonly')
    const rows = await promisify(store.index(USERNAME_INDEX).getAll(username))
    rows.sort((a, b) => (a.uploadedAt || 0) - (b.uploadedAt || 0))
    return rows.map(r => ({ ...r, category: normalizeCategory(r.category) }))
  } finally {
    db.close()
  }
}

async function putRecord(record) {
  const db = await openDB()
  try {
    await promisify(tx(db, 'readwrite').put(record))
  } finally {
    db.close()
  }
}

async function putMany(records) {
  if (!records.length) return
  const db = await openDB()
  try {
    const store = tx(db, 'readwrite')
    await Promise.all(records.map(r => promisify(store.put(r))))
  } finally {
    db.close()
  }
}

async function deleteRecord(id) {
  const db = await openDB()
  try {
    await promisify(tx(db, 'readwrite').delete(id))
  } finally {
    db.close()
  }
}

// ── Image compression ─────────────────────────────────────────────────
async function compressImage(file) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    try {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
      const w = Math.max(1, Math.round(bitmap.width * scale))
      const h = Math.max(1, Math.round(bitmap.height * scale))

      let blob
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(w, h)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(bitmap, 0, 0, w, h)
        blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY })
      } else {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
        blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY))
      }
      if (!blob) throw new Error('Empty blob')
      return { blob, mimeType: 'image/jpeg' }
    } finally {
      bitmap.close?.()
    }
  } catch {
    // Fallback: store original, unmodified.
    return { blob: file, mimeType: file.type || 'image/jpeg' }
  }
}

// ── Config (stays in localStorage — tiny) ─────────────────────────────
function readConfig(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { maxReuses: DEFAULT_MAX_REUSES }
    const parsed = JSON.parse(raw)
    return { maxReuses: Number(parsed.maxReuses) || DEFAULT_MAX_REUSES }
  } catch {
    return { maxReuses: DEFAULT_MAX_REUSES }
  }
}

function storageFailureMessage(err) {
  const name = err?.name || ''
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return 'This browser ran out of space saving your wardrobe. Remove old items or use smaller images.'
  }
  return 'Could not save your wardrobe. Check that storage is not blocked or full for this site.'
}

// ── One-time migration from the old localStorage+base64 format ────────
async function migrateLegacy(username) {
  const key = `${LEGACY_PREFIX}${username}`
  let raw
  try {
    raw = localStorage.getItem(key)
  } catch {
    return
  }
  if (!raw) return

  try {
    const legacy = JSON.parse(raw)
    if (!Array.isArray(legacy) || !legacy.length) {
      localStorage.removeItem(key)
      return
    }
    const records = await Promise.all(
      legacy.map(async (item) => {
        const res = await fetch(item.dataUrl)
        const blob = await res.blob()
        return {
          id: item.id,
          username,
          name: item.name,
          blob,
          mimeType: item.mimeType || blob.type || 'image/jpeg',
          uploadedAt: item.uploadedAt || Date.now(),
          usageCount: item.usageCount || 0,
          category: DEFAULT_CATEGORY,
        }
      })
    )
    await putMany(records)
    localStorage.removeItem(key)
  } catch {
    // Leave legacy key in place; next load will retry.
  }
}

// ── Hook ──────────────────────────────────────────────────────────────
export function useWardrobe(username) {
  const configKey = username ? `${CONFIG_PREFIX}${username}` : null

  const [items, setItems] = useState([])
  const [maxReuses, setMaxReusesState] = useState(
    () => (configKey ? readConfig(configKey).maxReuses : DEFAULT_MAX_REUSES)
  )
  const [storageError, setStorageError] = useState(null)

  const urlCacheRef = useRef(new Map())
  const currentUserRef = useRef(null)

  const attachUrl = useCallback((record) => {
    const cache = urlCacheRef.current
    let url = cache.get(record.id)
    if (!url) {
      url = URL.createObjectURL(record.blob)
      cache.set(record.id, url)
    }
    return { ...record, objectUrl: url }
  }, [])

  const revokeAll = useCallback(() => {
    for (const url of urlCacheRef.current.values()) URL.revokeObjectURL(url)
    urlCacheRef.current.clear()
  }, [])

  const revokeOne = useCallback((id) => {
    const cache = urlCacheRef.current
    const url = cache.get(id)
    if (url) {
      URL.revokeObjectURL(url)
      cache.delete(id)
    }
  }, [])

  useEffect(() => {
    currentUserRef.current = username

    if (!username) {
      revokeAll()
      setItems([])
      setMaxReusesState(DEFAULT_MAX_REUSES)
      setStorageError(null)
      return
    }

    setMaxReusesState(readConfig(`${CONFIG_PREFIX}${username}`).maxReuses)
    setStorageError(null)

    let cancelled = false
    ;(async () => {
      try {
        await migrateLegacy(username)
        const rows = await getAllForUser(username)
        if (cancelled || currentUserRef.current !== username) return
        revokeAll()
        setItems(rows.map(attachUrl))
      } catch (e) {
        if (cancelled) return
        setStorageError(storageFailureMessage(e))
      }
    })()

    return () => {
      cancelled = true
    }
  }, [username, attachUrl, revokeAll])

  useEffect(() => () => revokeAll(), [revokeAll])

  const addFiles = useCallback(
    async (files, category = DEFAULT_CATEGORY) => {
      if (!username) return []
      const cat = normalizeCategory(category)
      try {
        const compressed = await Promise.all(
          Array.from(files).map(async (file) => {
            const { blob, mimeType } = await compressImage(file)
            return {
              id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
              username,
              name: file.name,
              blob,
              mimeType,
              uploadedAt: Date.now(),
              usageCount: 0,
              category: cat,
            }
          })
        )
        await putMany(compressed)
        const withUrls = compressed.map(attachUrl)
        setItems(prev => [...prev, ...withUrls])
        setStorageError(null)
        return withUrls
      } catch (e) {
        const msg = storageFailureMessage(e)
        setStorageError(msg)
        throw new Error(msg)
      }
    },
    [username, attachUrl]
  )

  const removeItem = useCallback(
    async (id) => {
      if (!username) return
      try {
        await deleteRecord(id)
        revokeOne(id)
        setItems(prev => prev.filter(i => i.id !== id))
      } catch (e) {
        setStorageError(storageFailureMessage(e))
      }
    },
    [username, revokeOne]
  )

  const recordUsage = useCallback(
    async (ids) => {
      if (!ids?.length || !username) return
      const idSet = new Set(ids)
      try {
        const rows = await getAllForUser(username)
        const updates = rows
          .filter(r => idSet.has(r.id))
          .map(r => ({ ...r, usageCount: (r.usageCount || 0) + 1 }))
        await putMany(updates)
        setItems(prev =>
          prev.map(i =>
            idSet.has(i.id) ? { ...i, usageCount: (i.usageCount || 0) + 1 } : i
          )
        )
      } catch (e) {
        setStorageError(storageFailureMessage(e))
      }
    },
    [username]
  )

  const resetUsage = useCallback(async () => {
    if (!username) return
    try {
      const rows = await getAllForUser(username)
      const updates = rows.map(r => ({ ...r, usageCount: 0 }))
      await putMany(updates)
      setItems(prev => prev.map(i => ({ ...i, usageCount: 0 })))
    } catch (e) {
      setStorageError(storageFailureMessage(e))
    }
  }, [username])

  const setMaxReuses = useCallback(
    (n) => {
      const value = Math.max(1, Math.min(20, Number(n) || DEFAULT_MAX_REUSES))
      if (configKey) {
        try {
          localStorage.setItem(configKey, JSON.stringify({ maxReuses: value }))
        } catch (e) {
          setStorageError(storageFailureMessage(e))
          return
        }
      }
      setMaxReusesState(value)
    },
    [configKey]
  )

  return {
    items,
    addFiles,
    removeItem,
    recordUsage,
    resetUsage,
    maxReuses,
    setMaxReuses,
    storageError,
    clearStorageError: () => setStorageError(null),
  }
}
