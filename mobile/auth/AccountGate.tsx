import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Platform, Pressable, Text, useColorScheme, View } from 'react-native'
import { ClerkProvider, useClerk, useSession, useSignIn } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { requireOptionalNativeModule } from 'expo'
import { SignInPanel, type Language } from './SignInPanel'
import { attempt } from './flow'

export type Account = {
  userId: string
  hasPasskey: boolean
  passkeysEnabled: boolean
  enrolPasskey: () => Promise<void>
  signOut: () => Promise<void>
}

type GateProps = {
  language: Language
  publishableKey: string
  passkeysEnabled?: boolean
  onBack?: () => void
  children: (account: Account) => ReactNode
}

function nativePasskeys () {
  if (!requireOptionalNativeModule('ClerkExpoPasskeys')) return undefined
  const { passkeys } = require('@clerk/expo/passkeys') as typeof import('@clerk/expo/passkeys')
  return passkeys.isSupported() ? passkeys : undefined
}

export function AccountGate ({ publishableKey, ...props }: GateProps) {
  // A web preview, incomplete build or live instance must never request credentials.
  if (!['ios', 'android'].includes(Platform.OS) || !tokenCache || !/^pk_test_[a-zA-Z0-9_-]+={0,2}$/.test(publishableKey)) {
    return <SignInPanel language={props.language} preview passkeysEnabled={props.passkeysEnabled} onBack={props.onBack} />
  }
  const adapter = props.passkeysEnabled ? nativePasskeys() : undefined
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache} telemetry={{ disabled: true }} __experimental_passkeys={adapter}>
      <SessionGate {...props} passkeysEnabled={!!adapter} />
    </ClerkProvider>
  )
}

function SessionGate ({ language, passkeysEnabled = false, onBack, children }: Omit<GateProps, 'publishableKey'>) {
  const { isLoaded, isSignedIn, session } = useSession()
  const clerk = useClerk()
  const enrolling = useRef(false)
  const [leaving, setLeaving] = useState(false)
  const [exitFailed, setExitFailed] = useState(false)
  const [slow, setSlow] = useState(false)
  const dark = useColorScheme() === 'dark'
  const t = (pt: string, en: string) => language === 'pt-BR' ? pt : en
  useEffect(() => {
    if (isLoaded) {
      setSlow(false)
      if (!session) { setLeaving(false); setExitFailed(false) }
      return
    }
    const timer = setTimeout(() => setSlow(true), 12000)
    return () => clearTimeout(timer)
  }, [isLoaded, session])

  // Unmount the wallet before revoking the session. A failed sign-out stays
  // behind this gate and offers retry, never a false signed-out state.
  async function signOut () {
    setLeaving(true)
    setExitFailed(false)
    try {
      await clerk.signOut()
    } catch {
      setExitFailed(true)
      throw new Error('Session sign-out failed')
    }
  }

  if (isLoaded && !session) {
    return <SignIn language={language} passkeysEnabled={passkeysEnabled} onBack={onBack} />
  }
  if (!isLoaded || leaving || !isSignedIn || !session || session.status !== 'active' || session.currentTask) {
    const exitRequired = isLoaded && (!leaving || exitFailed)
    const text = exitFailed
      ? t('Não foi possível sair. Verifique a conexão e tente de novo.', 'Couldn’t sign out. Check your connection and try again.')
      : exitRequired
        ? t('Sua conta precisa de outra verificação. Saia e tente outro método.', 'Your account needs another verification step. Sign out and try another method.')
        : slow
          ? t('Confira sua conexão para continuar.', 'Check your connection to continue.')
          : null
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22, gap: 12 }}>
      {!exitRequired && <ActivityIndicator color={dark ? '#d3f596' : '#103e32'} accessibilityLabel={t('Aguarde', 'Please wait')} />}
      {text && <Text accessibilityLiveRegion="polite" style={{ textAlign: 'center', color: dark ? '#f2f6ec' : '#132f27' }}>{text}</Text>}
      {(exitRequired || (slow && onBack)) && <Pressable accessibilityRole="button"
        onPress={exitRequired ? () => { void signOut().catch(() => {}) } : onBack}
        style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 20 }}>
        <Text style={{ color: dark ? '#d3f596' : '#116142', fontWeight: '600' }}>
          {exitRequired ? t('Sair da conta', 'Sign out') : t('Voltar', 'Back')}
        </Text>
      </Pressable>}
    </View>
  }

  const user = session.user
  const sessionId = session.id
  async function enrolPasskey () {
    if (!passkeysEnabled || enrolling.current || clerk.session?.id !== sessionId) {
      throw new Error('Passkey enrolment unavailable')
    }
    enrolling.current = true
    try {
      const credential = await user.createPasskey()
      await user.reload()
      if (clerk.session?.id !== sessionId || !user.passkeys.some(item => item.id === credential.id)) {
        throw new Error('Passkey unconfirmed')
      }
    } catch {
      throw new Error('Passkey enrolment was not confirmed')
    } finally {
      enrolling.current = false
    }
  }
  return <Fragment key={sessionId}>{children({
    userId: user.id, signOut, enrolPasskey, hasPasskey: user.passkeys.length > 0, passkeysEnabled,
  })}</Fragment>
}

function SignIn ({ language, passkeysEnabled = false, onBack }: Pick<GateProps, 'language' | 'passkeysEnabled' | 'onBack'>) {
  const { signIn } = useSignIn()
  return <SignInPanel language={language} onBack={onBack} passkeysEnabled={passkeysEnabled}
    onAttempt={request => attempt(signIn, request, passkeysEnabled)} />
}
