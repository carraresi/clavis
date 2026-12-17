import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useColorScheme, View,
} from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { emailCode, validEmail } from '../ui/email'
import type { SignInRequest, SignInResult } from './flow'

export type Language = 'pt-BR' | 'en'
type PanelProps = {
  language: Language
  onBack?: () => void
  passkeysEnabled?: boolean
  preview?: boolean
  onAttempt?: (request: SignInRequest) => Promise<SignInResult>
}

const light = {
  surface: '#fffefa', ink: '#132f27', sub: '#51685f', line: '#b8c8bd', accent: '#116142',
  button: '#103e32', buttonText: '#fffefa', muted: '#f0f4ed', alert: '#8c3717',
}
const dark = {
  surface: '#132620', ink: '#f2f6ec', sub: '#b1c8bc', line: '#537969', accent: '#c3ed93',
  button: '#d3f596', buttonText: '#132f27', muted: '#203a30', alert: '#ffdab7',
}

export function SignInPanel ({ language, onBack, passkeysEnabled, onAttempt, preview = false }: PanelProps) {
  const palette = useColorScheme() === 'dark' ? dark : light
  const t = (pt: string, en: string) => language === 'pt-BR' ? pt : en
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [notice, setNotice] = useState<'extra' | 'sent' | 'failed' | 'passkey' | 'code' | null>(null)
  const [busy, setBusy] = useState<SignInRequest['type'] | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const locked = useRef(false)
  const readOnly = preview || !onAttempt
  const blocked = readOnly || busy !== null

  useEffect(() => {
    if (!cooldown) return
    const id = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000)
    return () => clearTimeout(id)
  }, [cooldown])

  async function submit (request: SignInRequest) {
    if (readOnly || !onAttempt || locked.current) return
    locked.current = true
    setBusy(request.type)
    setNotice(null)
    try {
      const result = await onAttempt(request)
      if (result === 'failed') {
        setNotice(request.type === 'verify' ? 'code' : request.type === 'passkey' ? 'passkey' : 'failed')
      } else if (result === 'extra') {
        setNotice('extra')
      } else if (result === 'sent') {
        setVerifying(true)
        setCooldown(30)
        if (request.type === 'resend') setNotice('sent')
      } else if (result === 'restart') {
        setVerifying(false)
      }
    } catch {
      setNotice('failed')
    } finally {
      setCode('')
      setBusy(null)
      locked.current = false
    }
  }

  const messages = {
    failed: t('Confira seu e-mail e sua conexão e tente de novo.', 'Check your email address and connection and try again.'),
    code: t('O código não foi confirmado. Tente de novo ou peça outro.', 'We couldn’t verify that code. Try again or request another.'),
    passkey: t('Não foi possível entrar com a chave de acesso. Você pode usar o e-mail.', 'Passkey sign-in didn’t finish. You can use email instead.'),
    extra: t('Sua conta exige outra verificação. Tente outro método de acesso.', 'Your account needs another verification step. Try another sign-in method.'),
    sent: t('Enviamos um novo código.', 'We sent a new code.'),
  }
  const action: SignInRequest = verifying ? { type: 'verify', code } : { type: 'send', email }
  const label = verifying ? t('Código de 6 dígitos', '6-digit code') : t('E-mail da sua conta', 'Account email')
  const primary = verifying ? t('Confirmar código', 'Verify code') : t('Receber código por e-mail', 'Email me a code')
  const ready = verifying ? code.length === 6 : validEmail(email)
  const back = verifying ? t('Usar outro e-mail', 'Use another email') : t('Voltar', 'Back')

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>
            {verifying ? t('Confira seu e-mail', 'Check your email') : t('Entre na Clavis', 'Sign in to Clavis')}
          </Text>
          <Text style={[styles.subtitle, { color: palette.sub }]}>
            {verifying
              ? t('Digite o código que enviamos para ', 'Enter the code we sent to ') + email.trim() + '.'
              : readOnly ? t('Veja como será o acesso pelo celular.', 'See how sign-in will work on your phone.') : t('Use o e-mail da sua conta de teste. Você vai receber um código de seis dígitos.', 'Use your test account email to get a six-digit code.')}
          </Text>
          {passkeysEnabled && !verifying && <>
            <Pressable accessibilityRole="button" disabled={blocked}
              onPress={() => submit({ type: 'passkey' })}
              style={({ pressed }) => [styles.button, { backgroundColor: palette.button, opacity: pressed ? .8 : 1 }]}>
              {busy === 'passkey' ? <ActivityIndicator color={palette.buttonText} /> :
                <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={palette.buttonText} strokeWidth={1.8}
                  strokeLinecap="round" strokeLinejoin="round" accessible={false}>
                  <Circle cx={8} cy={7} r={3.5} />
                  <Path d="M2 19v-1a6 6 0 0 1 11-3.3" />
                  <Circle cx={18} cy={11} r={3} />
                  <Path d="M18 14v7m0-4h2.5m-2.5 3h2" />
                </Svg>}
              <Text style={[styles.buttonText, { color: palette.buttonText }]}>
                {t('Entrar com chave de acesso', 'Sign in with a passkey')}
              </Text>
            </Pressable>
            <View style={styles.divider}>
              <View style={[styles.rule, { backgroundColor: palette.line }]} />
              <Text style={{ color: palette.sub }}>{t('ou', 'or')}</Text>
              <View style={[styles.rule, { backgroundColor: palette.line }]} />
            </View>
          </>}
          <Text style={[styles.label, { color: palette.ink }]}>{label}</Text>
          <TextInput key={verifying ? 'code' : 'email'} accessibilityLabel={label}
            editable={!blocked} autoCapitalize="none" autoCorrect={false}
            keyboardType={verifying ? 'number-pad' : 'email-address'}
            autoComplete={readOnly ? 'off' : verifying ? 'one-time-code' : 'email'}
            returnKeyType={verifying ? 'done' : 'send'} maxLength={verifying ? undefined : 254}
            autoFocus={verifying} value={verifying ? code : email}
            onChangeText={value => {
              setNotice(null)
              if (!verifying) { setEmail(value); return }
              const digits = emailCode(value)
              if (digits === undefined) { setCode(''); setNotice('code'); return }
              setCode(digits)
              if (digits.length === 6) void submit({ type: 'verify', code: digits })
            }}
            onSubmitEditing={() => ready && submit(action)}
            placeholder={verifying ? '000000' : t('nome@exemplo.com', 'name@example.com')}
            placeholderTextColor={palette.sub}
            style={[styles.input, verifying && styles.code, { backgroundColor: palette.surface, borderColor: palette.line, color: palette.ink }]}
          />
          <Pressable accessibilityRole="button" disabled={blocked || !ready} accessibilityState={{ disabled: blocked || !ready }}
            onPress={() => submit(action)}
            style={({ pressed }) => [styles.button, {
              backgroundColor: passkeysEnabled && !verifying ? palette.muted : palette.button,
              opacity: !ready || blocked ? .65 : pressed ? .75 : 1,
            }]}>
            {busy === action.type && <ActivityIndicator color={passkeysEnabled && !verifying ? palette.ink : palette.buttonText} />}
            <Text style={[styles.buttonText, { color: passkeysEnabled && !verifying ? palette.ink : palette.buttonText }]}>
              {primary}
            </Text>
          </Pressable>
          {notice && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={[styles.note, { color: notice === 'sent' ? palette.accent : palette.alert }]}>{messages[notice]}</Text>}
          {verifying && <Pressable accessibilityRole="button" disabled={blocked || cooldown > 0}
            onPress={() => submit({ type: 'resend' })} style={styles.link}>
            <Text style={[styles.buttonText, { color: cooldown > 0 ? palette.sub : palette.accent }]}>
              {cooldown > 0 ? t(`Reenviar em ${cooldown} s`, `Resend in ${cooldown}s`) : t('Reenviar código', 'Resend code')}
            </Text>
          </Pressable>}
          <Text style={[styles.note, { color: palette.sub }]}>
            {readOnly ? t('Nesta prévia, os campos estão desativados. Nenhum código será enviado.', 'Sign-in is disabled in this preview. No code will be sent.')
              : t('Trocou de celular? Entre na conta e escolha recuperar a carteira com seu backup.', 'New phone? Sign in, then choose to restore your wallet from a backup.')}
          </Text>
          {(verifying || onBack) && <Pressable accessibilityRole="button" disabled={!!busy}
            onPress={() => verifying ? submit({ type: 'restart' }) : onBack?.()} style={styles.link}>
            <Text style={[styles.buttonText, { color: palette.accent }]}>{back}</Text>
          </Pressable>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  content: { width: '100%', maxWidth: 460, padding: 22 },
  title: { fontSize: 31, fontWeight: '700', letterSpacing: -1, textAlign: 'center' },
  subtitle: { fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 7, marginBottom: 26 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 54, gap: 9, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16 },
  buttonText: { fontSize: 16, flexShrink: 1, fontWeight: '600', textAlign: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 13, marginVertical: 20 },
  rule: { height: 1, flex: 1 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  input: { fontSize: 16, minHeight: 54, paddingHorizontal: 15, paddingVertical: 12, borderWidth: 1, borderRadius: 14, marginBottom: 12 },
  code: { textAlign: 'center', letterSpacing: 4, paddingLeft: 19, fontSize: 24 },
  note: { marginTop: 16, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
})
