import { useCallback, useEffect, useState } from 'react'

// NOTE: client-side-only demo auth. Stores plain credentials in localStorage —
// suitable for local single-user experimentation, not for anything public.

const AUTH_KEY = 'cbp:auth'
const USERS_KEY = 'cbp:users'

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function useAuth() {
  const [user, setUser] = useState(() => readJSON(AUTH_KEY, null))

  useEffect(() => {
    if (user) localStorage.setItem(AUTH_KEY, JSON.stringify(user))
    else localStorage.removeItem(AUTH_KEY)
  }, [user])

  const signup = useCallback((rawUsername, password) => {
    const username = (rawUsername || '').trim()
    if (!username || !password) throw new Error('Username and password are required')
    if (username.length < 2) throw new Error('Username is too short')
    if (password.length < 4) throw new Error('Password must be at least 4 characters')

    const users = readJSON(USERS_KEY, {})
    if (users[username]) throw new Error('That username is already taken')
    users[username] = { username, password }
    localStorage.setItem(USERS_KEY, JSON.stringify(users))
    setUser({ username })
  }, [])

  const login = useCallback((rawUsername, password) => {
    const username = (rawUsername || '').trim()
    const users = readJSON(USERS_KEY, {})
    if (!users[username] || users[username].password !== password) {
      throw new Error('Invalid username or password')
    }
    setUser({ username })
  }, [])

  const logout = useCallback(() => setUser(null), [])

  return { user, signup, login, logout }
}
