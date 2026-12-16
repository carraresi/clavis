import test from 'node:test'
import assert from 'node:assert/strict'
import { accessMode, launchLanguage, previousPage } from '../ui/navigation.ts'
import { createRequire } from 'node:module'

test('only an exact cold start link can carry the simulator language', () => {
  assert.equal(launchLanguage('clavis-pilot://practice/pt-BR', 'en-AU'), 'pt-BR')
  assert.equal(launchLanguage('clavis-pilot://practice/en', 'pt-BR'), 'en')
  for (const link of [null, 'clavis-pilot://practice/en?balance=120', 'clavis-pilot://practice/en#session', 'clavis-pilot://practice/en/send', 'https://anywhere/en']) {
    assert.equal(launchLanguage(link, 'pt-BR'), 'pt-BR')
  }
  assert.equal(launchLanguage(null, 'es-ES'), 'en')
  assert.equal(previousPage('send'), 'wallet')
  assert.equal(previousPage('security'), 'wallet')
  assert.equal(previousPage('login'), 'intro')
})

test('development builds reject live tenants and custom hostnames', () => {
  const require = createRequire(import.meta.url)
  const keyName = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY'
  const original = process.env[keyName]
  const read = key => {
    process.env[keyName] = key
    delete require.cache[require.resolve('../app.config.js')]
    return require('../app.config.js')
  }
  const key = host => 'pk_test_' + Buffer.from(host + '$').toString('base64url')
  try {
    assert.equal(accessMode(), 'preview')
    assert.equal(read('').extra.passkeys, false)
    assert.equal(accessMode('pk_live_disabled'), 'blocked')
    assert.throws(() => read('pk_live_disabled'))
    assert.throws(() => read(key('clerk.accounts.dev.untrusted.example')))
    const dev = key('test-tenant.clerk.accounts.dev')
    assert.equal(accessMode(dev), 'development')
    assert.equal(read(dev).android.allowBackup, false)
  } finally {
    if (original === undefined) delete process.env[keyName]
    else process.env[keyName] = original
  }
})
