import { useEffect, useState } from 'react'
import { checkLogin, login } from '../api'

export default function LoginGate({ children }) {
  const [state, setState] = useState('checking')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    checkLogin().then(() => setState('in')).catch(() => setState('out'))
  }, [])

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      await login(password)
      setState('in')
    } catch (err) {
      setError(err.response?.data?.detail || 'Cannot reach the backend')
    }
  }

  if (state === 'in') return children
  if (state === 'checking') return null
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-primary)' }}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12, width: 300 }}>
        <h2>Smart Attendance</h2>
        <input className="input" type="password" placeholder="Admin password" autoFocus
               value={password} onChange={e => setPassword(e.target.value)} />
        <button className="btn btn-primary" type="submit">Sign in</button>
        {error && <span style={{ color: '#fb7185' }}>{error}</span>}
      </form>
    </div>
  )
}
