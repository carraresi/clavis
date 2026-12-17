import { Platform, Text, View } from 'react-native'
import { Action, Body, Content, Heading, usePalette } from './ui/shared'
import { WalletArt } from './ui/art'
import type { Language } from './ui/navigation'

type Props = { language: Language, open: () => void, practise: () => void }

export function DeviceStart ({ language, open, practise }: Props) {
  const pt = language === 'pt-BR'
  const c = usePalette()
  return <Content>
    <View style={{ flexGrow: 1, justifyContent: 'center', gap: 14 }}>
      <View style={{ width: '89%', alignSelf: 'center', maxWidth: 320, aspectRatio: 340 / 226 }}><WalletArt/></View>
      <Text style={{ fontWeight: '700', color: c.active, fontSize: 13, letterSpacing: 1.4 }}>
        CLAVIS LAB  ·  OFFLINE
      </Text>
      <Heading>{pt ? 'Teste a troca de celular' : 'Practise changing phones'}</Heading>
      <Body>{pt
        ? 'Crie uma carteira de teste ou recupere a sua em outro aparelho. Você usa o bloqueio do celular, sem precisar entrar na conta do site.'
        : 'Create a test wallet or restore it on a second phone. Use your phone’s screen lock without signing in to the website.'}</Body>
      {Platform.OS === 'android' && Platform.Version < 30 && <Body>{pt
        ? 'No Android 10, o teste exige biometria forte.'
        : 'On Android 10, this test requires strong biometrics.'}</Body>}
    </View>
    <View style={{ gap: 10 }}>
      <Action label={pt ? 'Testar recuperação' : 'Test recovery'} onPress={open}/>
      <Action label={pt ? 'Simular pagamentos' : 'Practise payments'} quiet onPress={practise}/>
    </View>
    <Text style={{ fontSize: 14, lineHeight: 20, color: c.sub }}>
      {pt ? 'Só para testes. Os saldos são fictícios. Nunca use uma carteira real neste aplicativo.'
        : 'For testing only. All balances are fictional. Never use a real wallet in this app.'}
    </Text>
  </Content>
}
