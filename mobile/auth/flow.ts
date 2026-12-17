import type { useSignIn } from '@clerk/expo'

type SignIn = ReturnType<typeof useSignIn>['signIn']
export type SignInRequest =
  | { type: 'send', email: string }
  | { type: 'verify', code: string }
  | { type: 'resend' | 'restart' | 'passkey' }
export type SignInResult = 'sent' | 'restart' | 'complete' | 'extra' | 'failed'

// Accept common mail formatting without truncating longer or ambiguous codes.
export function emailCode (input: string): string | undefined {
  const digits = input.replace(/[\s-]/g, '')
  return /^\d{0,6}$/.test(digits) ? digits : undefined
}

export function validEmail (input: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim())
}

// This pilot signs in existing accounts only. No fallback may silently sign up,
// skip a challenge, enrol a credential or unlock a wallet.
export async function attempt (
  signIn: SignIn,
  request: SignInRequest,
  passkeysEnabled: boolean,
): Promise<SignInResult> {
  try {
    switch (request.type) {
      case 'restart':
        return (await signIn.reset()).error ? 'failed' : 'restart'
      case 'send': {
        const emailAddress = request.email.trim()
        if (!validEmail(emailAddress)) return 'failed'
        // Supplying an email already creates the attempt in Clerk's current API.
        if ((await signIn.emailCode.sendCode({ emailAddress })).error) return 'failed'
        return signIn.status === 'needs_first_factor' ? 'sent' : 'extra'
      }
      case 'resend':
        if (signIn.status !== 'needs_first_factor') return 'extra'
        return (await signIn.emailCode.sendCode()).error ? 'failed' : 'sent'
      case 'verify':
        if (!/^\d{6}$/.test(request.code)) return 'failed'
        if ((await signIn.emailCode.verifyCode({ code: request.code })).error) return 'failed'
        break
      case 'passkey':
        if (!passkeysEnabled) return 'failed'
        if ((await signIn.passkey({ flow: 'discoverable' })).error) return 'failed'
        break
    }
    if (signIn.status !== 'complete' || !signIn.createdSessionId) return 'extra'
    // The gate waits for an active session even after finalize succeeds.
    return (await signIn.finalize({ navigate: async () => {} })).error ? 'failed' : 'complete'
  } catch {
    // Protect the entered address, code and provider diagnostics from UI and logs.
    return 'failed'
  }
}
