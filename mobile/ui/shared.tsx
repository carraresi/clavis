import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native'
import { Icon, WalletArt } from './art'
import type { Language } from './navigation'

const light = {
  surface: '#fffefa', ink: '#132f27', sub: '#51685f', line: '#dce6db', active: '#116142',
  soft: '#eff4ec', button: '#103e32', label: '#fffefa'
}
const dark = {
  surface: '#132620', ink: '#f2f6ec', sub: '#b1c8bc', line: '#30473e', active: '#c3ed93',
  soft: '#203a30', button: '#d3f596', label: '#103e32'
}
export const usePalette = () => useColorScheme() === 'dark' ? dark : light

export function useBack (back?: () => void) {
  useEffect(() => {
    if (!back || Platform.OS !== 'android') return
    const handle = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true })
    return () => handle.remove()
  }, [back])
}

type Children = { children: ReactNode }
export function Frame ({ language, setLanguage, preview, children }: Children & {
  language: Language, setLanguage: (language: Language) => void, preview: boolean
}) {
  const c = usePalette()
  const pt = language === 'pt-BR'
  return <View style={{ flex: 1, backgroundColor: c.surface }}>
    <View style={{ flex: 1, maxWidth: 460, width: '100%', alignSelf: 'center' }}>
      <View style={s.header}>
        <Text style={{ color: c.ink, fontWeight: '800', letterSpacing: -1.6, fontSize: 30 }}>clavis<Text style={{ color: '#62a654' }}>.</Text></Text>
        <Text style={[s.badge, { backgroundColor: c.soft, color: c.active }]}>
          {preview ? (pt ? 'Prévia' : 'Preview') : (pt ? 'Piloto' : 'Pilot')}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => setLanguage(pt ? 'en' : 'pt-BR')}
          accessibilityLabel={pt ? 'Switch to English' : 'Mudar para português'}
          style={({ pressed }) => [s.toggle, { borderColor: c.line, backgroundColor: pressed ? c.soft : c.surface }]}>
          <Text style={{ color: c.ink, fontSize: 14, fontWeight: '700' }}>{pt ? 'EN' : 'PT'}</Text>
        </Pressable>
      </View>
      {children}
    </View>
  </View>
}

export function Content ({ children }: Children) {
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    {children}
  </ScrollView>
}
export function Heading ({ children }: Children) {
  const c = usePalette()
  return <Text accessibilityRole="header" style={{ fontSize: 31, fontWeight: '700', letterSpacing: -1, color: c.ink }}>{children}</Text>
}
export function Body ({ children }: Children) {
  const c = usePalette()
  return <Text style={{ color: c.sub, fontSize: 16, lineHeight: 24 }}>{children}</Text>
}
export function Action ({ label, onPress, quiet = false, disabled = false }: {
  label: string, onPress: () => void, quiet?: boolean, disabled?: boolean
}) {
  const c = usePalette()
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    accessibilityState={{ disabled }}
    style={({ pressed }) => [s.action, { opacity: pressed || disabled ? 0.65 : 1, backgroundColor: quiet ? c.soft : c.button }]}>
    <Text style={{ color: quiet ? c.active : c.label, flexShrink: 1, fontWeight: '700', textAlign: 'center', fontSize: 16 }}>{label}</Text>
    {!quiet && <Icon name="arrow" color={c.label} size={20} />}
  </Pressable>
}

export function Start ({ language, explore, login, recovery }: {
  language: Language, explore?: () => void, login: () => void, recovery: () => void
}) {
  const pt = language === 'pt-BR'
  const c = usePalette()
  return <Content>
    <View style={{ flexGrow: 1, justifyContent: 'center', gap: 24 }}>
      <View style={{ width: '100%', aspectRatio: 340 / 226, maxWidth: 366, alignSelf: 'center' }}><WalletArt /></View>
      <View style={{ gap: 12 }}>
        <Heading>{pt ? 'Sua carteira Clavis' : 'Your Clavis wallet'}</Heading>
        <Body>{explore
          ? (pt ? 'Teste a troca de celular, receba dólares digitais e envie um presente para um amigo. Tudo com saldo fictício.'
            : 'Try switching phones, receiving digital dollars and sending a gift to a friend. All balances are fictional.')
          : (pt ? 'Uma carteira nova começa do zero. Seu saldo e histórico de testes ficam no simulador.'
            : 'A new wallet starts at zero. Your practice balance and activity stay in the simulator.')}</Body>
      </View>
    </View>
    <View style={{ gap: 10 }}>
      {explore && <Action label={pt ? 'Explorar a carteira' : 'Explore the wallet'} onPress={explore} />}
      <Action quiet={!!explore} label={explore ? (pt ? 'Ver como entrar' : 'Preview sign-in') : (pt ? 'Entrar na Clavis' : 'Sign in to Clavis')} onPress={login} />
      <Pressable accessibilityRole="button" onPress={recovery} style={({ pressed }) => [s.link, { opacity: pressed ? 0.6 : 1 }]}>
        <Icon name="key" color={c.active} size={18} />
        <Text style={{ color: c.active, fontSize: 15, fontWeight: '600', flexShrink: 1 }}>
          {pt ? 'E se eu trocar de celular?' : 'What if I change phones?'}
        </Text>
      </Pressable>
    </View>
  </Content>
}

export function Recovery ({ language, back }: { language: Language, back: () => void }) {
  const pt = language === 'pt-BR'
  const c = usePalette()
  useBack(back)
  return <Content>
    <Icon name="key" color={c.active} size={42} />
    <Heading>{pt ? 'Troca de celular' : 'Changing phones'}</Heading>
    <Body>{pt ? 'Seu e-mail ou sua chave de acesso abre a conta Clavis. Para recuperar a carteira em outro celular, você também precisa de uma cópia de segurança.' :
      'Your email or passkey lets you sign in to Clavis. To restore the wallet on another phone, you also need a backup.'}</Body>
    <Body>{pt ? 'No Clavis Lab para Android, guarde o arquivo protegido e a senha em lugares separados. Se tiver o celular antigo, também pode usar os dois QR. Nunca compartilhe sua senha ou os códigos.' :
      'In Clavis Lab for Android, keep the protected file and password separate. If you still have your old phone, you can also use both QR codes. Never share passwords or codes.'}</Body>
    <Action label={pt ? 'Voltar' : 'Back'} onPress={back}/>
  </Content>
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, paddingVertical: 12, gap: 12 },
  badge: { fontWeight: '600', fontSize: 13, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 16, overflow: 'hidden' },
  toggle: { marginLeft: 'auto', borderWidth: 1, borderRadius: 22, minHeight: 44, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: 22, paddingVertical: 20, flexGrow: 1, gap: 18 },
  action: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 14, minHeight: 54, borderRadius: 17 },
  link: { flexDirection: 'row', gap: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center' }
})
