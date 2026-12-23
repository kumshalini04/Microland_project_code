import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'

export default function Login() {
  const [users, setUsers] = useState([])
  const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => { api('/users').then(setUsers).catch(e => setError(e.message)) }, [])

  function pick(user) {
    sessionStorage.setItem('user', JSON.stringify(user))
    navigate(user.role === 'organiser' ? '/dashboard' : '/events')
  }
  return (
    <>
      <h1>Choose a user</h1>
      {error && <p>{error}</p>}
      {users.map(u => <button key={u.id} onClick={() => pick(u)}>{u.name} ({u.role})</button>)}
    </>
  )
}
