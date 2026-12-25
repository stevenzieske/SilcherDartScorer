import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useAuthStore } from '../../stores/auth.store'
import PageHeader from '../../components/ui/PageHeader'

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
        <div className="min-h-screen bg-bg flex flex-col">
            <PageHeader title="Admin" back="/" backLabel="Home" />
            <main className="flex-1 flex flex-col items-center justify-center p-6 animate-slide-up">
                <div className="card p-5 flex flex-col gap-4 w-full max-w-xs">
                    <label className="field">
                        <span className="field-label">Admin PIN</span>
                        <input type="password" inputMode="numeric" value={input} autoFocus
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && login()}
                            className="input text-center text-2xl tracking-widest" />
                    </label>
                    {error && <p className="text-danger text-center" role="alert">{error}</p>}
                    <button type="button" onClick={login} disabled={loading} className="btn btn-primary btn-block">
                        {loading ? 'Checking…' : 'Log in'}
                    </button>
                </div>
            </main>
        </div>
    )
}
