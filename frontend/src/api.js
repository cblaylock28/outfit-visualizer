export const API_BASE = import.meta.env.VITE_API_BASE_URL || ''
export const API_TOKEN = import.meta.env.VITE_API_TOKEN || ''

export const apiUrl = (path) => `${API_BASE}${path}`
