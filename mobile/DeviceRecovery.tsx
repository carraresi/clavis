import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AppState, KeyboardAvoidingView, Platform, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { Camera, CameraView } from 'expo-camera'
import { randomUUID } from 'expo-crypto'
import qrcode from 'qrcode-generator'
import Svg, { Path } from 'react-native-svg'
import { Action, Body, Content, Heading, useBack, usePalette } from './ui/shared'
import type { Language } from './ui/navigation'
import { useLocalWallet } from './wdk'
import { validBackup, type TestBackup } from './wdk/recovery'
import { grouped, manual, scanFirst, scanSecond, sheet, type First } from './wdk/backup-entry'

type Props = { language: Language, mode: 'backup' | 'restore', onBack: () => void, openFile?: () => void }
type Step = 'start' | 'paper' | 'display' | 'manual' | 'scan' | 'paired' | 'review'
const empty: TestBackup = { copy: 'CV8R-A-', key: 'CV8R-B-', reference: '' }
const fontFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace'
const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }

// In contrast to a sample payment QR, a backup must never be an image URL,
// accessible label, route parameter, clipboard value or persistent file.
function PrivateQR ({ payload }: { payload: string }) {
  const { width } = useWindowDimensions()
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(payload)
    qr.make()
    const n = qr.getModuleCount()
    let path = ''
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'
      }
    }
    return { path, size: n + 8 }
  }, [payload])
  const pixels = Math.min(264, width - 52)
  return <View {...hidden} style={{ alignSelf: 'center', backgroundColor: '#fff', borderRadius: 12 }}>
    <Svg width={pixels} height={pixels} viewBox={'0 0 ' + size + ' ' + size}>
      <Path fill="#000" d={path}/>
    </Svg>
  </View>
}

// Native only. Access applies capture protection and the WDK session gates
// both operations. JS strings cannot be reliably erased from memory.
export function DeviceRecovery ({ language, mode, onBack, openFile }: Props) {
  const wallet = useLocalWallet()
  const c = usePalette()
  const t = (br: string, en: string) => language === 'pt-BR' ? br : en
  const [step, go] = useState<Step>('start')
  const [output, setOutput] = useState<{ backup: TestBackup, pairing: string } | null>(null)
  const [first, setFirst] = useState<First | null>(null)
  const [input, setInput] = useState<TestBackup>(empty)
  const [second, showSecond] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState<'camera'|'code'|'verify'|'expired'|'entry'|null>(null)
  const working = useRef(false)
  const cameraActive = useRef(false)
  const active = useRef(true)
  const epoch = useRef(0)
  const restore = mode === 'restore'
  const eligible = wallet.status === (restore ? 'new' : 'ready')

  function clear () {
    epoch.current++
    cameraActive.current = false
    setOutput(null)
    setInput(empty)
    setFirst(null)
    showSecond(false)
    fail(null)
    go('start')
  }
  function back () {
    if (working.current) return
    clear()
    if (step === 'start') onBack()
  }
  useBack(back)
  useEffect(() => {
    active.current = true
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background' || (state === 'inactive' && !working.current)) clear()
    })
    return () => {
      listener.remove()
      active.current = false
      cameraActive.current = false
      epoch.current++
    }
  }, [])
  useEffect(() => { if (!eligible) clear() }, [eligible])
  // Only accepted manual edits renew the inactivity window. Each displayed
  // part and camera view keeps its own fixed deadline, even on a re-render.
  const manualInput = step === 'manual' ? input : null
  const restoring = step === 'review' && busy
  useLayoutEffect(() => {
    if (step === 'start' || restoring) return
    const timeout = setTimeout(() => {
      // A tap can start the OS prompt before the busy state is committed.
      // The session still invalidates the operation on background or logout.
      if (!active.current || (step === 'review' && working.current)) return
      clear()
      fail('expired')
    }, 120000)
    return () => clearTimeout(timeout)
  }, [step, second, manualInput, restoring])

  async function perform (operation: 'display'|'paper'|'restore'|'scan') {
    if (!eligible || working.current || AppState.currentState !== 'active') return
    if (operation === 'restore' && (step !== 'review' || !validBackup(input))) return
    working.current = true
    const turn = ++epoch.current
    const current = () => active.current && epoch.current === turn && AppState.currentState === 'active'
    setBusy(true)
    fail(null)
    try {
      if (operation === 'scan') {
        const permission = await Camera.requestCameraPermissionsAsync()
        if (!current()) return
        if (!permission.granted) { clear(); fail('camera'); return }
        cameraActive.current = true
        go('scan')
      } else if (operation === 'restore') {
        const ok = await wallet.restore(input)
        if (!current()) return
        clear()
        if (ok) onBack()
        else fail('verify')
      } else {
        const backup = await wallet.backup()
        if (!current()) return
        if (!backup) { fail('verify'); return }
        setOutput({ backup, pairing: randomUUID() })
        go(operation)
      }
    } catch {
      if (current()) { clear(); fail(operation === 'scan' ? 'camera' : 'verify') }
    } finally {
      working.current = false
      if (active.current) setBusy(false)
    }
  }

  function scan (data?: string) {
    if (!cameraActive.current || !eligible || AppState.currentState !== 'active') return
    cameraActive.current = false
    if (!data) { clear(); fail('camera'); return }
    if (!first) {
      const result = scanFirst(data)
      if (!result) { go('start'); fail('code'); return }
      setFirst(result)
      go('paired')
    } else {
      const result = scanSecond(first, data)
      if (!result) { go('paired'); fail('code'); return }
      setInput(result)
      setFirst(null)
      go('review')
    }
  }

  function field (name: keyof TestBackup, label: string) {
    const value = input[name].slice(name === 'reference' ? 0 : 7)
    const count = name === 'reference' ? 16 : name === 'key' ? 43 : t('59 ou 80', '59 or 80')
    return <View style={{ gap: 5 }}>
      <Text style={{ color: c.ink, fontWeight: '600', fontSize: 16 }}>{label}</Text>
      <TextInput value={grouped(value, name === 'reference' ? 4 : 5)} accessibilityLabel={label}
        editable={!busy} autoCorrect={false} autoCapitalize="none" autoComplete="off" spellCheck={false}
        importantForAutofill="noExcludeDescendants" textContentType="none" contextMenuHidden
        secureTextEntry keyboardType="ascii-capable"
        onChangeText={text => {
          const updated = manual(name, text)
          if (updated === undefined) { fail('entry'); return }
          setInput(previous => previous[name] === updated ? previous : { ...previous, [name]: updated })
          fail(null)
        }}
        style={{ color: c.ink, borderWidth: 1, borderColor: c.line, padding: 12, borderRadius: 14,
          fontFamily, fontSize: 16, minHeight: 48 }}/>
      <Text style={{ color: c.sub }}>{value.length} / {count}</Text>
    </View>
  }

  const reference = (value: string) => <View style={{ backgroundColor: c.soft, padding: 14, gap: 6, borderRadius: 16 }}>
    <Text style={{ color: c.sub }}>{t('Referência da carteira', 'Wallet reference')}</Text>
    <Text {...hidden} selectable={false} style={{ color: c.ink, fontFamily, fontSize: 17, fontWeight: '600' }}>
      {grouped(value)}
    </Text>
  </View>
  const warning = error && <Text accessibilityLiveRegion="polite" style={{ color: c.ink, fontSize: 16, lineHeight: 23 }}>
    {error === 'camera' ? t('Câmera indisponível. Confira a permissão ou use os códigos em papel.',
      'Camera unavailable. Check camera permission or use your paper codes.') :
      error === 'code' ? (first ? t('Confira se este é o QR B da mesma cópia.', 'Check that this is QR B from the same backup.') :
        t('Use o QR A do piloto Clavis.', 'Use QR A from Clavis Pilot.')) :
      error === 'entry' ? t('Confira os caracteres e o tamanho do código.', 'Check the characters and length of your code.') :
      error === 'expired' ? t('Tempo esgotado. Comece de novo.', 'Time expired. Start again.') :
      t('Não foi possível verificar a cópia. Confira os códigos e o desbloqueio do celular.',
        'Could not verify the backup. Check the codes and your device lock.')}
  </Text>
  const cancel = <Action label={step === 'start' ? t('Voltar', 'Back') : t('Cancelar', 'Cancel')} quiet onPress={back} disabled={busy}/>
  if (!eligible) return null
  if (output && (step === 'paper' || step === 'display')) {
    const { backup, pairing } = output
    const code = second ? backup.key : backup.copy
    const transfer = step === 'display'
    return <Content key={second ? 'B' : 'A'}>
      <Heading>{second ? t('B · Chave da cópia', 'B · Backup key') : t('A · Cópia de teste', 'A · Test backup')}</Heading>
      <Body>{transfer ? (second ?
        t('Leia o QR B pelo novo celular e confira se a referência é igual nos dois aparelhos.',
          'Scan QR B on the new phone and check that both phones show the same reference.') :
        t('No outro celular, abra o piloto, escolha recuperar e leia o QR A. Confira a referência antes de continuar.',
          'On the other phone, open the pilot, choose restore and scan QR A. Compare the references before continuing.')) :
        (second ? t('Anote a parte B em outro papel e guarde as partes em lugares separados.',
          'Write part B on a second sheet and keep the parts in separate places.') :
          t('Anote a parte A e a referência. Respeite as maiúsculas e ignore os espaços.',
            'Write down part A and the reference. Match upper and lower case and ignore spaces.'))}</Body>
      {transfer ? <PrivateQR payload={sheet(backup, pairing, second ? 'B' : 'A')}/> :
        <View {...hidden} style={{ backgroundColor: c.soft, borderRadius: 16, padding: 16 }}>
          <Text selectable={false} style={{ fontFamily, fontSize: 17, color: c.ink, lineHeight: 27 }}>
            {code.slice(0, 7) + '\n' + grouped(code.slice(7), 5)}
          </Text>
        </View>}
      {reference(backup.reference)}
      <Body>{t('A tela se fecha em dois minutos. Nunca fotografe nem compartilhe os códigos.',
        'This screen closes in two minutes. Never photograph or share these codes.')}</Body>
      <Action label={second ? t('Concluir', 'Done') : t('Mostrar parte B', 'Show part B')}
        onPress={second ? () => { clear(); onBack() } : () => showSecond(true)}/>
      {second && <Action quiet label={t('Rever parte A', 'View part A again')} onPress={() => showSecond(false)}/>}
      {cancel}
    </Content>
  }

  if (step === 'scan') return <Content>
    <Heading>{first ? t('Leia o QR B', 'Scan QR B') : t('Leia o QR A', 'Scan QR A')}</Heading>
    <Body>{t('Aponte a câmera para o código no celular original.', 'Point the camera at the code on your original phone.')}</Body>
    <View {...hidden} style={{ borderRadius: 22, overflow: 'hidden', aspectRatio: 1, width: '100%' }}>
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={event => scan(event.data)} onMountError={() => scan()}/>
    </View>
    {cancel}
  </Content>
  if (step === 'paired' && first) return <Content>
    <Heading>{t('Confira a referência', 'Check the reference')}</Heading>
    {reference(first.reference)}
    <Body>{t('Se os dois celulares mostram a mesma referência, abra a parte B no celular original. Se houver diferença, cancele.',
      'If both phones show this reference, open part B on the original phone. Cancel if the references differ.')}</Body>
    {warning}
    <Action disabled={busy} label={t('Confere. Ler QR B', 'Match confirmed. Scan QR B')} onPress={() => perform('scan')}/>
    {cancel}
  </Content>
  if (step === 'review') return <Content>
    <Heading>{t('É a sua carteira?', 'Is this your wallet?')}</Heading>
    {reference(input.reference)}
    <Body>{t('Compare a referência com a do primeiro celular ou do papel. Se for a mesma, confirme sua identidade para recuperar a carteira de teste.',
      'Compare this reference with your original phone or paper copy. If it matches, verify your identity to restore the test wallet.')}</Body>
    <Action disabled={busy || !validBackup(input)} label={busy ? t('Verificando…', 'Checking…') :
      t('Confirmar e recuperar', 'Confirm and restore')} onPress={() => perform('restore')}/>
    {cancel}
  </Content>
  if (step === 'manual') return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <Content>
      <Heading>{t('Códigos em papel', 'Paper codes')}</Heading>
      <Body>{t('Digite só o trecho após cada prefixo, sem espaços. Nunca digite palavras de recuperação.',
        'Enter only the text after each prefix, without spaces. Never enter recovery words.')}</Body>
      {field('reference', t('Referência', 'Reference'))}
      {field('copy', t('Parte A · CV8R-A-', 'Part A · CV8R-A-'))}
      {field('key', t('Parte B · CV8R-B-', 'Part B · CV8R-B-'))}
      {warning}
      <Action disabled={!!error || !validBackup(input)} label={t('Conferir referência', 'Check reference')} onPress={() => go('review')}/>
      {cancel}
    </Content>
  </KeyboardAvoidingView>

  return <Content>
    <Heading>{restore ? t('Recuperar neste celular', 'Restore on this phone') : t('Troca de celular', 'Changing phones')}</Heading>
    {restore && openFile && <>
      <Body>{t('Se você recebeu a cópia por e-mail, baixe o anexo primeiro. Você também pode escolher o arquivo no Drive.',
        'If you emailed yourself a backup, download the attachment first. You can also choose a file from Drive.')}</Body>
      <Action label={t('Abrir arquivo de backup', 'Open backup file')} onPress={openFile} disabled={busy}/>
    </>}
    <Body>{restore ? t('Use o piloto no celular antigo para mostrar dois códigos QR, um por vez. A câmera só abre quando você escolhe ler um código.',
      'Use the pilot on your old phone to show two QR codes, one at a time. The camera only opens when you choose to scan.') :
      t('Passe a carteira de teste para outro celular com dois códigos QR. Para guardar uma cópia sem depender do aparelho, escolha a opção em papel.',
        'Transfer your test wallet to another phone using two QR codes. To keep a backup without relying on your phone, choose paper.')}</Body>
    <Body>{t('Quem tiver as duas partes poderá abrir a carteira. Use só os seus aparelhos. Nunca use dinheiro real.',
      'Anyone with both parts can open this wallet. Use only your own phones. Never use real funds.')}</Body>
    {warning}
    <Action quiet={restore && !!openFile} disabled={busy} label={busy ? t('Verificando…', 'Checking…') :
      restore ? t('Ler QR A', 'Scan QR A') : t('Mostrar QR A', 'Show QR A')}
      onPress={() => perform(restore ? 'scan' : 'display')}/>
    <Action quiet disabled={busy} label={restore ? t('Usar códigos em papel', 'Use paper codes') :
      t('Criar cópia em papel', 'Create paper backup')}
      onPress={() => { if (restore) { clear(); go('manual') } else void perform('paper') }}/>
    {cancel}
  </Content>
}
