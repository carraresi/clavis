import { useState } from 'react'
import { SignInPanel } from './auth/SignInPanel'
import type { Language, Page } from './ui/navigation'
import { Frame, Start, Recovery, useBack } from './ui/shared'
import { Wallet } from './ui/Wallet'

export function Preview ({ initialLanguage, onLanguageChange, onExit }: {
  initialLanguage: Language, onLanguageChange?: (language: Language) => void, onExit?: () => void
}) {
  const [language, set] = useState(initialLanguage)
  const [page, go] = useState<Extract<Page,'intro'|'login'|'recovery'|'wallet'>>('intro')
  const back = () => go('intro')
  useBack(page === 'login' ? back : undefined)
  return <Frame language={language} setLanguage={lang => { set(lang); onLanguageChange?.(lang) }} preview>
    {page === 'intro' && !onExit && <Start language={language} explore={() => go('wallet')} login={() => go('login')} recovery={() => go('recovery')} />}
    {page === 'login' && <SignInPanel language={language} preview passkeysEnabled onBack={back} />}
    {page === 'recovery' && <Recovery language={language} back={back} />}
    {(page === 'wallet' || (onExit && page === 'intro')) && <Wallet language={language} onExit={onExit || back} />}
  </Frame>
}
