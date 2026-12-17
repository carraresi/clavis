import { useEffect, useState } from 'react'
import { Linking, useColorScheme } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { getLocales } from 'expo-localization'
import Constants from 'expo-constants'
import { applicationId } from 'expo-application'
import { Access, LocalAccess } from './Access'
import { DeviceStart } from './DeviceStart'
import { Preview } from './Preview'
import { accessMode, launchLanguage, type Language } from './ui/navigation'
import { Body, Content, Frame, Recovery, Start, usePalette } from './ui/shared'

const key = (process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || '').trim()
const mode = accessMode(key, Constants.expoConfig?.extra?.offline === true, applicationId || undefined)

function Pilot ({ initialLanguage }: { initialLanguage: Language }) {
  const [language, set] = useState(initialLanguage)
  const [page, go] = useState<'intro'|'login'|'recovery'|'practice'>('intro')
  const back = () => go('intro')

  if (mode === 'preview') return <Preview initialLanguage={initialLanguage} />
  if (mode === 'device') {
    if (page === 'practice') return <Preview initialLanguage={language} onLanguageChange={set} onExit={back}/>
    return <Frame language={language} setLanguage={set} preview={false}>
      {page === 'login' ? <LocalAccess language={language} onBack={back}/> :
        <DeviceStart language={language} open={() => go('login')} practise={() => go('practice')}/>}
    </Frame>
  }
  return <Frame language={language} setLanguage={set} preview={false}>
    {mode === 'blocked' ? <Content><Body>{language === 'pt-BR' ? 'Configuração inválida para o piloto.' : 'Invalid pilot configuration.'}</Body></Content> :
      page === 'intro' ? <Start language={language} login={() => go('login')} recovery={() => go('recovery')} /> :
        page === 'recovery' ? <Recovery language={language} back={back} /> :
          <Access language={language} publishableKey={key} passkeysEnabled={Constants.expoConfig?.extra?.passkeys === true} onBack={back}/>}
  </Frame>
}

export default function App () {
  const [initial, set] = useState<Language | null>(null)
  const scheme = useColorScheme()
  const c = usePalette()
  useEffect(() => {
    const device = getLocales()[0]?.languageTag || 'en'
    let active = true
    Linking.getInitialURL().catch(() => null).then(url => {
      if (active) set(launchLanguage(url, device))
    })
    return () => { active = false }
  }, [])

  return <SafeAreaProvider>
    <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      {initial && <Pilot initialLanguage={initial}/>}
    </SafeAreaView>
  </SafeAreaProvider>
}
