export type Language = 'pt-BR' | 'en'
export type Page = 'intro' | 'login' | 'recovery' | 'wallet' | 'security' | 'send' | 'receive'
export type Asset = 'USDT' | 'BTC' | 'XAUT'

// A launch link conveys one preference. Neither the path nor a query string can
// choose an account, unlock a wallet or inject a payment.
export function launchLanguage (url: string | null, device: string) : Language {
  if (url === 'clavis-pilot://practice/pt-BR') return 'pt-BR'
  if (url === 'clavis-pilot://practice/en') return 'en'
  return device.toLowerCase().split('-')[0] === 'pt' ? 'pt-BR' : 'en'
}

export function previousPage (page: Page): Page {
  if (page === 'security' || page === 'send' || page === 'receive') return 'wallet'
  return 'intro'
}

// Account identifiers and balances do not cross a change in session.
export function accessMode (key?: string, offline = false, packageName?: string) {
  if (offline || packageName === 'com.rodrigocarraresi.clavis.pilot.offline') {
    return offline && !key && packageName === 'com.rodrigocarraresi.clavis.pilot.offline' ? 'device' : 'blocked'
  }
  if (!key) return 'preview'
  return /^pk_test_[a-zA-Z0-9_-]+={0,2}$/.test(key) ? 'development' : 'blocked'
}
