import { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native'
import { Action, Body, Content, Heading, useBack, usePalette } from './ui/shared'
import type { Language } from './ui/navigation'
import { useLocalWallet } from './wdk'
import { validBackup, type TestBackup } from './wdk/recovery'

type Props = { language: Language, mode: 'backup' | 'restore', onBack: () => void }
const empty: TestBackup = { copy: 'CV8R-A-', key: 'CV8R-B-', reference: '' }

// Native, inside Access's capture protection. No clipboard, autofill, sharing,
// analytics, route params or persistence. JS strings cannot be securely erased.
export function DeviceRecovery ({ language, mode, onBack }: Props) {
  const wallet = useLocalWallet()
  const c = usePalette()
  const t = (br: string, en: string) => language === 'pt-BR' ? br : en
  const [output, setOutput] = useState<TestBackup | null>(null)
  const [input, setInput] = useState<TestBackup>(empty)
  const [second, showSecond] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const working = useRef(false)
  const active = useRef(true)
  const restore = mode === 'restore'
  const eligible = wallet.status === (restore ? 'new' : 'ready')

  function close () {
    if (working.current) return
    setInput(empty)
    setOutput(null)
    onBack()
  }
  useBack(close)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  useEffect(() => {
    if (!eligible) { setOutput(null); setInput(empty) }
  }, [eligible])
  useEffect(() => {
    if (!output) return
    // Restrict exposure if a phone is left unattended on either sheet.
    const timeout = setTimeout(() => { setOutput(null); showSecond(false) }, 120000)
    return () => clearTimeout(timeout)
  }, [output, second])

  async function verify () {
    if (!eligible || working.current) return
    working.current = true
    setBusy(true)
    setFailed(false)
    try {
      if (restore) {
        const result = await wallet.restore(input)
        if (!active.current) return
        if (result) onBack()
        else setFailed(true)
      } else {
        const result = await wallet.backup()
        if (!active.current) return
        if (result) setOutput(result)
        else setFailed(true)
      }
    } catch {
      if (active.current) setFailed(true)
    } finally {
      working.current = false
      if (active.current) setBusy(false)
    }
  }

  function field (name: keyof TestBackup, label: string, max: number) {
    const prefix = name === 'copy' ? 'CV8R-A-' : name === 'key' ? 'CV8R-B-' : ''
    return <View style={{ gap: 6 }}>
      <Text style={{ color: c.ink, fontWeight: '600', fontSize: 16 }}>{label}</Text>
      <TextInput value={input[name].slice(prefix.length)} accessibilityLabel={label} editable={!busy} maxLength={max}
        autoCorrect={false} autoCapitalize="none" autoComplete="off" spellCheck={false}
        importantForAutofill="noExcludeDescendants" textContentType="none" contextMenuHidden
        secureTextEntry={name !== 'reference'} keyboardType="ascii-capable"
        onChangeText={text => {
          if (name === 'reference') text = text.toLowerCase()
          if (!(name === 'reference' ? /^[0-9a-f]*$/ : /^[a-zA-Z0-9_-]*$/).test(text)) return
          setInput(previous => ({ ...previous, [name]: prefix + text }))
          setFailed(false)
        }}
        style={{ color: c.ink, borderWidth: 1, borderColor: c.line, padding: 12, borderRadius: 14, fontSize: 16, minHeight: 48 }}/>
      <Text style={{ color: c.sub }}>{input[name].length - prefix.length} / {name === 'copy' ? t('59 ou 80', '59 or 80') : max}</Text>
    </View>
  }

  if (!eligible) return null
  const code = output && (second ? output.key : output.copy)
  if (output && code) return <Content key={second ? 'key' : 'copy'}>
    <Heading>{second ? t('B · Chave da cópia', 'B · Backup key') : t('A · Cópia de teste', 'A · Test backup')}</Heading>
    <Body>{second ?
      t('Anote a chave em outro papel. Guarde os dois em lugares diferentes. Quem tiver os dois poderá abrir a carteira de teste.',
        'Write the key on a separate sheet. Store them apart. Anyone with both can open your test wallet.') :
      t('Anote o código e a referência em papel. Inclua o prefixo e respeite as maiúsculas. Os espaços só ajudam na leitura.',
        'Write down the code and reference on paper. Include the prefix and match capital letters. Ignore the spaces.')}</Body>
    <View style={{ padding: 16, gap: 10, backgroundColor: c.soft, borderRadius: 16 }}>
      <Text selectable={false} style={{ color: c.ink, fontSize: 17, fontWeight: '600', lineHeight: 26,
        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
        {code.slice(0, 7) + '\n' + code.slice(7).match(/.{1,5}/g)?.join(' ')}
      </Text>
      {!second && <Text style={{ color: c.active, fontSize: 16, fontWeight: '600' }}>
        {t('Referência', 'Reference') + '\n' + output.reference.match(/.{4}/g)?.join(' ')}
      </Text>}
    </View>
    <Body>{t('Este código some em dois minutos. Não tire fotos nem envie a ninguém.',
      'This code disappears after two minutes. Never photograph it or send it to anyone.')}</Body>
    <Action label={second ? t('Concluir', 'Done') : t('Ver a chave separada', 'View separate key')}
      onPress={second ? close : () => showSecond(true)} />
    {second && <Action label={t('Rever a parte A', 'Review part A')} onPress={() => showSecond(false)} quiet />}
    {!second && <Action label={t('Cancelar', 'Cancel')} onPress={close} quiet />}
  </Content>

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Content>
      <Heading>{restore ? t('Recuperar no celular', 'Restore on this phone') : t('Cópia de segurança', 'Back up your wallet')}</Heading>
      <Body>{restore ?
        t('Use apenas os dois códigos do piloto Clavis e a referência do celular original. Digite só o que aparece abaixo de cada prefixo, sem espaços. Nunca digite palavras de recuperação.',
          'Use only the two Clavis pilot codes and the reference from your original phone. Enter only what appears below each prefix, without spaces. Never enter recovery words.') :
        t('Separe dois papéis. Após confirmar sua identidade, anote uma parte em cada um. Use os dois códigos juntos para recuperar a carteira de teste em outro aparelho.',
          'Prepare two sheets of paper. Verify your identity and write one part on each. Both codes are needed to restore the test wallet on another device.')}</Body>
      {restore && <>
        {field('reference', t('Referência do primeiro celular', 'Original phone reference'), 16)}
        {field('copy', t('Cópia · CV8R-A-', 'Backup · CV8R-A-'), 80)}
        {field('key', t('Chave · CV8R-B-', 'Key · CV8R-B-'), 43)}
      </>}
      <Body>{t('Apenas para testes de Bitcoin. Nunca use com dinheiro real.', 'For Bitcoin tests only. Never use with real funds.')}</Body>
      {failed && <View accessibilityLiveRegion="polite"><Body>{restore ?
        t('Não foi possível confirmar a recuperação. Confira as duas partes, a referência e o desbloqueio do aparelho.',
          'Could not confirm recovery. Check both parts, your reference and device unlock.') :
        t('Não foi possível gerar a cópia. Confira o desbloqueio do celular e tente de novo.',
          'Could not create the backup. Check your device lock and try again.')}</Body></View>}
      <Action label={busy ? t('Verificando…', 'Checking…') : restore ? t('Conferir e recuperar', 'Check and restore') :
        t('Gerar cópia de teste', 'Create test backup')} disabled={busy || (restore && !validBackup(input))} onPress={verify} />
      <Action label={t('Voltar', 'Back')} onPress={close} disabled={busy} quiet />
    </Content>
  </KeyboardAvoidingView>
}
