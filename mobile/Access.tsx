import { useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { AccountGate, type Account } from './auth/AccountGate'
import { useLocalWallet, WalletProvider } from './wdk'
import type { Language } from './ui/navigation'
import { Icon } from './ui/art'
import { Action, Body, Content, Heading, usePalette } from './ui/shared'
import { Wallet } from './ui/Wallet'

type Props = {
  language: Language
  publishableKey: string
  passkeysEnabled: boolean
  onBack: () => void
}

// Native route only. Keep capture protection active across login, local device
// verification and the wallet, including transitions between these screens.
export function Access (props: Props) {
  usePreventScreenCapture('clavis-access')
  return (
    <AccountGate {...props}>
      {account => (
        <WalletProvider key={account.userId} userId={account.userId} language={props.language}>
          <DeviceAccess account={account} language={props.language} />
        </WalletProvider>
      )}
    </AccountGate>
  )
}

function DeviceAccess ({ account, language }: { account: Account, language: Language }) {
  const { status, error, open, lock } = useLocalWallet()
  const t = (pt: string, en: string) => language === 'pt-BR' ? pt : en
  const { active } = usePalette()
  const [enrolment, setEnrolment] = useState<'idle' | 'pending' | 'confirmed' | 'failed'>('idle')
  const inFlight = useRef(false)
  const enrolling = enrolment === 'pending'
  const hasPasskey = account.hasPasskey || enrolment === 'confirmed'

  // The account gate hides the wallet and handles retry if revocation fails.
  const signOut = () => account.signOut().catch(() => {})

  async function verifyDevice () {
    if (inFlight.current) return
    inFlight.current = true
    try { await open() }
    catch { lock() }
    finally { inFlight.current = false }
  }

  async function enrol () {
    if (inFlight.current) return
    inFlight.current = true
    setEnrolment('pending')
    try {
      await account.enrolPasskey()
      setEnrolment('confirmed')
    } catch {
      setEnrolment('failed')
    } finally {
      inFlight.current = false
    }
  }

  if (status === 'ready') {
    return <Wallet language={language} onExit={lock} onSignOut={signOut} hasPasskey={hasPasskey} />
  }

  const exit = <Action quiet label={t('Sair da conta', 'Sign out')} onPress={signOut} disabled={enrolling} />
  if (status === 'loading' || status === 'authenticating') {
    return <Content>
      <ActivityIndicator size="large" color={active} />
      <Body>{status === 'loading'
        ? t('Verificando a carteira neste aparelho…', 'Checking for a wallet on this device…')
        : t('Confirme sua identidade no aparelho.', 'Verify your identity on this device.')}</Body>
      {status === 'loading' && exit}
    </Content>
  }
  if (status === 'error') {
    // Retry only the local lookup. Creating a wallet needs a separate choice.
    return <Content>
      <Heading>{t('Carteira indisponível', 'Wallet unavailable')}</Heading>
      <Body>{t('Não foi possível verificar a carteira neste aparelho. Desbloqueie o aparelho e tente de novo.',
        'We couldn’t check the wallet on this device. Unlock your device and try again.')}</Body>
      <Action label={t('Tentar de novo', 'Try again')} onPress={lock} disabled={enrolling} />
      {exit}
    </Content>
  }

  const creating = status === 'new'
  const notice = error === 'unavailable'
    ? t('Configure o bloqueio de tela ou a biometria nos ajustes do aparelho e tente de novo.',
      'Set up a screen lock or biometrics in your device settings and try again.')
    : error === 'cancelled'
      ? t('Verificação cancelada. Tente de novo quando quiser.', 'Verification cancelled. You can try again at any time.')
      : error === 'failed'
        ? t('Não foi possível abrir a carteira. Tente de novo.', 'We couldn’t open the wallet. Please try again.')
        : null
  return <Content>
    <Icon name={creating ? 'wallet' : 'lock'} color={active} size={42} />
    <Heading>{creating ? t('Sua carteira de teste', 'Your test wallet') : t('Carteira bloqueada', 'Wallet locked')}</Heading>
    <Body>{creating
      ? t('Confirme sua identidade para criar uma carteira neste aparelho. Use apenas para testes. Nunca envie dinheiro real.',
        'Verify your identity to create a wallet on this device. Only use it for testing. Never send real money.')
      : t('Confirme sua identidade neste aparelho para abrir a carteira de teste.',
        'Verify your identity on this device to open your test wallet.')}</Body>
    {notice && <View accessibilityLiveRegion="polite"><Body>{notice}</Body></View>}
    <Action disabled={enrolling} onPress={verifyDevice}
      label={creating ? t('Criar carteira de teste', 'Create test wallet') : t('Desbloquear carteira', 'Unlock wallet')} />
    <Body>{t('A carteira fica neste aparelho. Ainda não é possível recuperá-la em outro, mesmo entrando na sua conta.',
      'Your wallet stays on this device. You can’t restore it on another device yet, even if you sign in.')}</Body>
    {account.passkeysEnabled && !hasPasskey &&
      <Action quiet disabled={enrolling} onPress={enrol}
        label={enrolling ? t('Aguardando confirmação…', 'Waiting for confirmation…')
          : t('Criar chave de acesso para a conta', 'Create a passkey for your account')} />}
    {(enrolment === 'confirmed' || enrolment === 'failed') && <View accessibilityLiveRegion="polite">
      <Body>{enrolment === 'confirmed'
        ? t('Chave de acesso criada. Você já pode usá-la para entrar na conta.', 'Passkey created. You can use it the next time you sign in.')
        : t('Não foi possível confirmar a chave de acesso. Você ainda pode entrar por e-mail.',
          'We couldn’t confirm the passkey. You can still sign in by email.')}</Body>
    </View>}
    {exit}
  </Content>
}
