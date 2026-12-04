'use client'
import { useState } from 'react'
import Link from 'next/link'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/passwordRules'

export function ResetPasswordForm({ tokenHash }: { tokenHash: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [state, setState] = useState<'idle' | 'submitting' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (password !== confirm) { setError('The two passwords don’t match.'); return }
    setState('submitting')
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tokenHash, password }),
    })
    if (res.ok) { setState('done'); return }
    const body = await res.json().catch(() => null)
    setError(body?.error ?? 'Something went wrong. Try again later.')
    setState('idle')
  }

  if (state === 'done') {
    return (
      <div className="card space-y-4 text-sm">
        <p className="text-positive">Your password has been changed.</p>
        <Link href="/login" className="btn-gold w-full justify-center">Log in</Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="card space-y-4">
      <div>
        <label htmlFor="password" className="field-label">New password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field-input"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <p className="mt-1 text-xs text-muted">At least {MIN_PASSWORD_LENGTH} characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className="field-label">Repeat new password</label>
        <input
          id="confirm"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="field-input"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
      </div>
      {error && (
        <p role="alert" className="alert-error">
          {error}{' '}
          {error.includes('new one') && <Link href="/forgot-password" className="underline">Ask for a new link</Link>}
        </p>
      )}
      <button type="submit" disabled={state === 'submitting'} className="btn-gold w-full">
        {state === 'submitting' ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  )
}
