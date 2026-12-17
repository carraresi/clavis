import { useEffect, useRef, useState } from 'react'
import { AppState, NativeModules, Platform, TextInput } from 'react-native'
import { Action, Body, Content, Heading, useBack, usePalette } from './ui/shared'
import type { Language } from './ui/navigation'
import { useLocalWallet } from './wdk'
import { pack, passwordOK, unpack } from './wdk/file'

interface Adapter {
  choose: (sealed: string) => Promise<string | null>
  seal: (record: string, password: string) => Promise<string>
  decrypt: (sealed: string, password: string) => Promise<string>
}
export const documents: Adapter | undefined = Platform.OS === 'android' ? NativeModules.ClavisLabFile : undefined

type Props = { language: Language, file: string | null, cancel: () => void, save: (ciphertext: string) => void }

export function FileBackup ({ language, file, cancel, save }: Props) {
  const wallet = useLocalWallet()
  const c = usePalette()
  const t = (pt: string, en: string) => language === 'pt-BR' ? pt : en
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const alive = useRef(true)
  const restoring = file !== null
  const valid = passwordOK(password) && (restoring || repeat === password)
  useBack(() => { if (!pending.current) cancel() })
  useEffect(() => {
    alive.current = true
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background') {
        alive.current = false
        setPassword('')
        setRepeat('')
        cancel()
      }
    })
    return () => { alive.current = false; sub.remove() }
  }, [cancel])
  useEffect(() => {
    if (busy) return
    const timer = setTimeout(cancel, 120000)
    return () => clearTimeout(timer)
  }, [password, repeat, busy, cancel])

  async function submit () {
    const adapter = documents
    if (!adapter || pending.current || !valid || AppState.currentState !== 'active') return
    pending.current = true
    setBusy(true)
    setPassword('')
    setRepeat('')
    setFailed(false)
    const active = () => alive.current && AppState.currentState === 'active'
    try {
      if (file !== null) {
        const ok = await wallet.restoreFile(async () => unpack(await adapter.decrypt(file, password)))
        if (ok) return
      } else {
        const backup = await wallet.backup()
        if (backup && active()) {
          const encrypted = await adapter.seal(pack(backup), password)
          if (active()) { save(encrypted); return }
        }
      }
    } catch { /* Keep provider diagnostics and all credentials out of the UI. */ }
    finally {
      pending.current = false
      if (alive.current) setBusy(false)
    }
    if (active()) setFailed(true)
  }

  function field (label: string, value: string, edit: (next: string) => void) {
    return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.sub}
      secureTextEntry autoCapitalize="none" autoCorrect={false} spellCheck={false}
      autoComplete="off" importantForAutofill="noExcludeDescendants" editable={!busy}
      value={value} onChangeText={next => { edit(next); setFailed(false) }}
      style={{ borderRadius: 14, borderColor: c.line, borderWidth: 1, padding: 14, minHeight: 52,
        color: c.ink, fontSize: 16 }}/>
  }
  return <Content>
    <Heading>{restoring ? t('Abra seu backup', 'Open your backup') : t('Proteja seu backup', 'Protect your backup')}</Heading>
    <Body>{restoring ? t('Use a senha que você criou para este arquivo. Depois, confirme no celular.',
      'Use the password you chose for this file, then confirm on your phone.') :
      t('Crie uma senha exclusiva com pelo menos 15 caracteres. Experimente quatro palavras sem relação entre si. Guarde a senha separada do arquivo.',
        'Choose a unique password of at least 15 characters. Try four unrelated words. Keep it separate from the file.')}</Body>
    {field(t('Senha do backup', 'Backup password'), password, setPassword)}
    {!restoring && field(t('Repita a senha', 'Repeat password'), repeat, setRepeat)}
    {!!password && !passwordOK(password) && <Body>{t('Use ao menos 15 caracteres variados, até 128, sem espaços nas pontas.',
      'Use 15 to 128 varied characters, with no leading or trailing spaces.')}</Body>}
    {!restoring && !!repeat && repeat !== password && <Body>{t('As senhas são diferentes.', 'Passwords do not match.')}</Body>}
    {failed && <Body>{t('Confira o arquivo, a senha e a confirmação do celular. Tente novamente.',
      'Check your file, password and phone verification. Try again.')}</Body>}
    <Action disabled={busy || !valid} onPress={submit} label={busy ? t('Verificando…', 'Checking…') :
      restoring ? t('Recuperar com a senha', 'Restore with password') : t('Escolher onde salvar', 'Choose where to save')}/>
    <Body>{restoring ? t('Sem a senha, use o celular antigo ou outra cópia. O e-mail sozinho não abre este arquivo.',
      'Without the password, use your old phone or another backup. Email alone cannot open this file.') :
      t('Salve no Drive ou em Arquivos. Se enviar a cópia para seu e-mail, anexe só o arquivo. A Clavis não consegue redefinir a senha.',
      'Save to Drive or Files. If you email yourself a copy, attach only the file. Clavis cannot reset this password.')}</Body>
    <Action quiet disabled={busy} label={t('Cancelar', 'Cancel')} onPress={cancel}/>
  </Content>
}
