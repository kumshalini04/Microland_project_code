const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000') + '/api'

export const currentUser = () => JSON.parse(sessionStorage.getItem('user') || 'null')

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': currentUser()?.id || '' },
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || 'Request failed')
  return data
}
