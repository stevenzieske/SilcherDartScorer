import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth.store'

export default function AdminLogin() {
    const navigate = useNavigate()
    const { setPin } = useAuthStore()
    const [input, setInput] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    async function login() {
        const pin = input.trim()
        if (!pin) return
        setLoading(true)
        setError('')
        try {
            await axios.get('/api/auth/verify', {
                headers: { Authorization: `Bearer ${pin}` },
            })
            setPin(pin)
            navigate('/admin')
        } catch {
            setError('Incorrect PIN')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-6 gap-6 animate-slide-up">
            <div className="text-center">
                <h1 className="text-2xl font-bold text-fg">Admin</h1>
                <p className="text-muted text-sm mt-1">Enter your PIN to continue</p>
            </div>
            <div className="bg-surface border border-line rounded-2xl p-6 flex flex-col gap-4 w-full max-w-xs">
                <input
                    type="password"
                    inputMode="numeric"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && login()}
                    placeholder="PIN"
                    className="bg-surface-2 border border-line-strong rounded-xl px-4 py-3 text-fg placeholder-gray-500 outline-none focus:border-line-strong text-center text-2xl tracking-widest transition-colors"
                    autoFocus
                />
                {error && <p className="text-danger text-sm text-center">{error}</p>}
                <button onClick={login} disabled={loading}
                    className="bg-accent hover:bg-accent-dark disabled:opacity-50 text-accent-fg py-3 rounded-xl font-semibold transition-colors">
                    {loading ? 'Checking…' : 'Enter'}
                </button>
                <button onClick={() => navigate('/')}
                    className="text-muted hover:text-fg text-sm text-center transition-colors">
                    Cancel
                </button>
            </div>
        </div>
    )
}
