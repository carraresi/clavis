// The only preference the payments app can accept from practice. Never pass
// an origin URL, state object, completion flag or identity to wallet creation.
export function startFromPractice (language) {
  return Object.freeze({
    language: language === 'pt-BR' ? 'pt-BR' : 'en',
    screen: 'choose-create-or-restore'
  })
}
