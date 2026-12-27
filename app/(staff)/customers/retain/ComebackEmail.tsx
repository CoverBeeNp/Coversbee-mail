'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { sendComeback } from '@/lib/customers/comeback'
import { COMEBACK_SUBJECT, MAX_MESSAGE, MAX_SUBJECT } from '@/lib/customers/comebackText'
import { Modal, useModalClose } from '../../finance/Modal'

type Props = { customerId: string; name: string; email: string; message: string }

export function ComebackEmail(props: Props) {
  return (
    <Modal triggerLabel="Email" triggerClassName="btn-outline" title={`Email ${props.name}`}>
      <ComebackForm {...props} />
    </Modal>
  )
}

function ComebackForm({ customerId, name, email, message }: Props) {
  const router = useRouter()
  const close = useModalClose()
  const [subject, setSubject] = useState(COMEBACK_SUBJECT)
  const [text, setText] = useState(message)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(event: React.FormEvent) {
    event.preventDefault()
    setSending(true)
    setError(null)
    try {
      const problem = await sendComeback(customerId, subject, text)
      if (problem) setError(problem)
      else {
        close()
        router.refresh()
      }
    } catch {
      setError("Couldn't reach the server. Check the Email log before trying again, in case it went out.")
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={send} className="space-y-4 whitespace-normal text-left">
      <p className="text-sm text-ink-soft [overflow-wrap:anywhere]">Goes straight to {email} when you press Send email.</p>
      <label className="field-label">
        Subject
        <input className="field-input mt-1" value={subject} maxLength={MAX_SUBJECT} onChange={(e) => setSubject(e.target.value)} required />
      </label>
      <label className="field-label">
        Message
        <textarea rows={8} className="field-input mt-1" value={text} maxLength={MAX_MESSAGE} onChange={(e) => setText(e.target.value)} required />
        <span className="mt-1 block text-xs font-normal text-muted">Starts with &ldquo;Hi {name}&rdquo; and ends with a button to the website and an unsubscribe link.</span>
      </label>
      {error && <p role="alert" className="alert-error">{error}</p>}
      <button type="submit" className="btn-gold" disabled={sending}>{sending ? 'Sending…' : 'Send email'}</button>
    </form>
  )
}
