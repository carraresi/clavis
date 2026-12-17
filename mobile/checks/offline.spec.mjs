import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { accessMode } from '../ui/navigation.ts'

const lab = 'com.rodrigocarraresi.clavis.pilot.offline'
const pilot = 'com.rodrigocarraresi.clavis.pilot'
const dev = 'pk_test_' + Buffer.from('test-tenant.clerk.accounts.dev$').toString('base64url')

test('device mode needs both a separate application ID and the lab build flag', () => {
  assert.equal(accessMode(undefined, true, lab), 'device')
  for (const id of [undefined, pilot, lab + '.other']) {
    assert.equal(accessMode('', true, id), 'blocked')
  }
  assert.equal(accessMode('', false, lab), 'blocked')
  for (const key of [dev, 'pk_live_invalid']) {
    assert.equal(accessMode(key, true, lab), 'blocked')
    assert.equal(accessMode(key, false, lab), 'blocked')
  }
  assert.equal(accessMode(undefined, false, pilot), 'preview')
  assert.equal(accessMode(dev, false, pilot), 'development')
})

const require = createRequire(import.meta.url)
function config (offline, key = '') {
  const prev = process.env
  try {
    process.env = { ...prev, EXPO_PUBLIC_CLAVIS_DEVICE_PILOT: offline ? '1' : '',
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: key, EXPO_PUBLIC_CLERK_PASSKEYS: 'enabled' }
    delete require.cache[require.resolve('../app.config.js')]
    return require('../app.config.js')
  } finally {
    process.env = prev
    delete require.cache[require.resolve('../app.config.js')]
  }
}

test('offline Android strips network, microphone, storage and overlay permissions and refuses account keys', () => {
  const build = config(true)
  assert.equal(build.android.package, lab)
  assert.equal(build.android.allowBackup, false)
  assert.equal(build.updates.enabled, false)
  assert.deepEqual(build.extra, { offline: true, passkeys: false })
  assert.equal(build.plugins.some(([name]) => name === '@clerk/expo'), false)
  for (const name of ['READ_MEDIA_IMAGES', 'INTERNET', 'ACCESS_NETWORK_STATE', 'RECORD_AUDIO', 'SYSTEM_ALERT_WINDOW',
    'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']) {
    assert.ok(build.android.blockedPermissions.includes('android.permission.' + name))
  }
  assert.ok(!build.android.blockedPermissions.includes('android.permission.CAMERA'))
  for (const key of [dev, 'pk_live_invalid']) assert.throws(() => config(true, key))
})

test('screen review has no camera, and passkeys stay in the separate account pilot', () => {
  const preview = config(false)
  assert.ok(preview.android.blockedPermissions.includes('android.permission.CAMERA'))
  assert.deepEqual(preview.extra, { offline: false, passkeys: false })
  const account = config(false, dev)
  assert.equal(account.android.package, pilot)
  assert.deepEqual(account.extra, { offline: false, passkeys: true })
  assert.ok(!account.android.blockedPermissions.includes('android.permission.INTERNET'))
})
