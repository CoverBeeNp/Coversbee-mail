'use client'
import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

// Public page, outside proxy.ts's matcher.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'submitting' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setState('submitting')
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    if (res.ok) { setState('done'); return }
    const body = await res.json().catch(() => null)
    setError(body?.error ?? 'Something went wrong. Try again later.')
    setState('idle')
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Image src="/logo.png" alt="CoversBee" width={56} height={54} />
          <div>
            <h1 className="text-xl font-bold text-ink">Reset your password</h1>
            <p className="text-sm text-muted">We&rsquo;ll email you a link to choose a new one</p>
          </div>
        </div>
        {state === 'done' ? (
          <div className="card space-y-4 text-sm">
            <p className="text-ink">
              If <strong>{email}</strong> has a staff account, a reset link is on its way from info@coversbee.com.np. It
              works once and expires in 1 hour. Check your spam folder if it doesn&rsquo;t arrive.
            </p>
            <Link href="/login" className="btn-gold w-full justify-center">Back to log in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card space-y-4">
            <div>
              <label htmlFor="email" className="field-label">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
                autoComplete="email"
                required
              />
            </div>
            {error && <p role="alert" className="alert-error">{error}</p>}
            <button type="submit" disabled={state === 'submitting'} className="btn-gold w-full">
              {state === 'submitting' ? 'Sending…' : 'Send reset link'}
            </button>
            <p className="text-center text-sm">
              <Link href="/login" className="text-muted hover:text-ink">Back to log in</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
