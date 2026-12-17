import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { AccountGate, type Account } from './auth/AccountGate'
import { useLocalWallet, WalletProvider } from './wdk'
import type { Language } from './ui/navigation'
import { Icon } from './ui/art'
import { Action, Body, Content, Heading, usePalette } from './ui/shared'
import { documents, FileBackup } from './FileBackup'
import { DeviceRecovery } from './DeviceRecovery'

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

// The device-only APK has its own Android application ID and no network permission.
// It never constructs a Clerk identity or opens an existing account wallet.
export function LocalAccess ({ language, onBack }: { language: Language, onBack: () => void }) {
  usePreventScreenCapture('clavis-device')
  return <WalletProvider userId="offline-lab-v1" language={language}>
    <DeviceAccess language={language} onBack={onBack}/>
  </WalletProvider>
}

function DeviceAccess ({ account, language, onBack }: { account?: Account, language: Language, onBack?: () => void }) {
  const { status, error, open, lock, restored } = useLocalWallet()
  const t = (pt: string, en: string) => language === 'pt-BR' ? pt : en
  const { active } = usePalette()
  const [enrolment, setEnrolment] = useState<'idle' | 'pending' | 'confirmed' | 'failed'>('idle')
  const [recovery, setRecovery] = useState<'backup'|'restore'|null>(null)
  useEffect(() => { setRecovery(null) }, [status])
  const [file, setFile] = useState<string | null | undefined>(undefined)
  const [result, setResult] = useState<'saved' | 'cancelled' | 'failed' | null>(null)
  const fileAvailable = !account && !!documents
  const closeFile = useCallback(() => setFile(undefined), [])
  const selecting = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  // The Android picker backgrounds the app and locks WDK. Only a sealed
  // envelope may outlive that transition. Never auto-unlock on return.
  async function choose (sealed = '') {
    if (!documents || !fileAvailable || selecting.current) return
    selecting.current = true
    setFile(undefined)
    setRecovery(null)
    setResult(null)
    try {
      const response = await documents.choose(sealed)
      if (!mounted.current) return
      if (!response) setResult('cancelled')
      else if (sealed) setResult(response === 'verified' ? 'saved' : 'failed')
      else setFile(response)
    } catch { if (mounted.current) setResult('failed') }
    finally { selecting.current = false }
  }
  const feedback = result && <View accessibilityLiveRegion="polite">
    <Body>{result === 'saved' ? t('Backup salvo e conferido. Confira a sincronização antes de trocar de celular.',
      'Backup saved and checked. Check that it synced before switching phones.') :
      result === 'cancelled' ? t('Seleção cancelada.', 'Selection cancelled.') :
      t('Não foi possível conferir o arquivo. Tente de novo e mantenha sua cópia anterior.',
        'Could not verify the file. Try again and keep your previous backup.')}</Body>
  </View>
  const inFlight = useRef(false)
  const enrolling = enrolment === 'pending'
  const hasPasskey = account?.hasPasskey || enrolment === 'confirmed'

  // The account gate hides the wallet and handles retry if revocation fails.
  const signOut = () => {
    if (account) return account.signOut().catch(() => {})
    lock()
    onBack?.()
  }
  const exitLabel = account ? t('Sair da conta', 'Sign out') : t('Voltar ao início', 'Back to start')

  async function verifyDevice () {
    if (inFlight.current) return
    inFlight.current = true
    try { await open() }
    catch { lock() }
    finally { inFlight.current = false }
  }

  async function enrol () {
    if (inFlight.current || !account) return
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

  if (fileAvailable && file !== undefined && (file === null ? status === 'ready' : status === 'new')) {
    return <FileBackup file={file} language={language} cancel={closeFile} save={choose}/>
  }
  if ((status === 'ready' && recovery === 'backup') || (status === 'new' && recovery === 'restore')) {
    return <DeviceRecovery language={language} mode={recovery} openFile={fileAvailable ? () => choose() : undefined} onBack={() => setRecovery(null)} />
  }
  if (status === 'ready') {
    return <Content>
      <Icon name="shield" size={42} color={active}/>
      <Heading>{t('Carteira de teste aberta', 'Test wallet unlocked')}</Heading>
      {feedback}
      <Body>{t('Use apenas para testes. Os pagamentos estão desativados.',
        'For testing only. Payments are disabled.')}</Body>
      {fileAvailable && <>
        <Action label={t('Salvar backup', 'Save backup')} onPress={() => { setResult(null); setFile(null) }}/>
        <Body>{t('Com um arquivo e uma senha, você pode recuperar a carteira mesmo se perder este celular.',
          'A file and a password let you recover your wallet even if you lose this phone.')}</Body>
      </>}
      <Action quiet={fileAvailable} label={fileAvailable ? t('Usar QR ou papel', 'Use QR or paper') :
        t('Transferir ou criar cópia', 'Transfer or back up')} onPress={() => { setResult(null); setRecovery('backup') }}/>
      <Action quiet label={t('Bloquear carteira', 'Lock wallet')} onPress={lock}/>
      <Action quiet label={exitLabel} onPress={signOut}/>
    </Content>
  }

  const exit = <Action quiet label={exitLabel} onPress={signOut} disabled={enrolling} />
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
      <Body>{t('Desbloqueie o celular e tente de novo. Se o problema continuar, feche e abra o aplicativo sem apagar os dados.',
        'Unlock your phone and try again. If the problem persists, close and reopen the app without clearing its data.')}</Body>
      <Action label={t('Tentar de novo', 'Try again')} onPress={lock} disabled={enrolling} />
      {exit}
    </Content>
  }

  const creating = status === 'new'
  const notice = error === 'unavailable'
    ? Platform.OS === 'android' && Platform.Version < 30
      ? t('No Android 10, você precisa de biometria forte. Verifique as opções de segurança do celular.',
        'Android 10 requires strong biometrics. Check your phone’s security settings.')
      : t('Configure o bloqueio de tela ou a biometria nos ajustes do aparelho e tente de novo.',
      'Set up a screen lock or biometrics in your device settings and try again.')
    : error === 'cancelled'
      ? t('Verificação cancelada. Tente de novo quando quiser.', 'Verification cancelled. You can try again at any time.')
      : error === 'failed'
        ? t('Não foi possível abrir a carteira. Tente de novo.', 'We couldn’t open the wallet. Please try again.')
        : null
  return <Content>
    <Icon name={creating ? 'wallet' : 'lock'} color={active} size={42} />
    <Heading>{restored ? t('Carteira recuperada', 'Wallet restored') :
      creating ? t('Sua carteira de teste', 'Your test wallet') : t('Carteira bloqueada', 'Wallet locked')}</Heading>
    {feedback}
    <Body>{restored ? t('A referência confere. A carteira está bloqueada neste celular. Desbloqueie para concluir o teste.',
      'The reference matches. Your wallet is locked on this phone. Unlock it to finish the test.') : creating
      ? t('Confirme sua identidade para criar uma carteira neste aparelho. Use apenas para testes. Nunca envie dinheiro real.',
        'Verify your identity to create a wallet on this device. Only use it for testing. Never send real money.')
      : t('Confirme sua identidade neste aparelho para abrir a carteira de teste.',
        'Verify your identity on this device to open your test wallet.')}</Body>
    {notice && <View accessibilityLiveRegion="polite"><Body>{notice}</Body></View>}
    <Action disabled={enrolling} onPress={verifyDevice}
      label={creating ? t('Criar carteira de teste', 'Create test wallet') : t('Desbloquear carteira', 'Unlock wallet')} />
    {creating && <Action quiet disabled={enrolling} label={t('Recuperar carteira de teste', 'Restore test wallet')}
      onPress={() => setRecovery('restore')}/>}
    <Body>{creating && fileAvailable
      ? t('Trocou de celular? Recupere sua carteira com o arquivo e a senha, os códigos em papel ou o celular antigo.',
        'New phone? Restore with your file and password, paper codes or your old phone.')
      : creating
      ? t('Já tem os códigos do piloto? Escolha recuperar antes de criar outra carteira. Nunca digite aqui as palavras de uma carteira real.',
        'Already have pilot codes? Restore before creating another wallet. Never enter recovery words from a real wallet here.')
      : t('A carteira fica protegida neste aparelho. Abra a carteira para criar uma cópia de segurança.',
        'Your wallet is protected on this device. Unlock it to create a backup.')}</Body>
    {account?.passkeysEnabled && !hasPasskey &&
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
