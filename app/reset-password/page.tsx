import Image from 'next/image'
import Link from 'next/link'
import { ResetPasswordForm } from './reset-password-form'

// Public page, outside proxy.ts's matcher. Opening it uses nothing up: the
// token is only spent when the form is submitted, so email scanners that
// pre-fetch the link can't break it.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token_hash?: string }> }) {
  const { token_hash: tokenHash } = await searchParams

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Image src="/logo.png" alt="CoversBee" width={56} height={54} />
          <div>
            <h1 className="text-xl font-bold text-ink">Choose a new password</h1>
            <p className="text-sm text-muted">Coversbee Data staff account</p>
          </div>
        </div>
        {tokenHash ? (
          <ResetPasswordForm tokenHash={tokenHash} />
        ) : (
          <div className="card space-y-4 text-sm">
            <p className="text-ink">This reset link is incomplete. Ask for a new one.</p>
            <Link href="/forgot-password" className="btn-gold w-full justify-center">Ask for a new link</Link>
          </div>
        )}
      </div>
    </div>
  )
}
