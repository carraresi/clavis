import { AppRegistry } from 'react-native'
import { Preview } from './Preview'
import type { Language } from './ui/navigation'

function localise (language: Language) {
  document.documentElement.lang = language
  document.title = language === 'en' ? 'Clavis · Preview' : 'Clavis · Prévia'
}

const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'pt-BR'
localise(language)
AppRegistry.registerComponent('ClavisReview', () => () =>
  <Preview initialLanguage={language} onLanguageChange={localise} />)
AppRegistry.runApplication('ClavisReview', { rootTag: document.getElementById('root') })
