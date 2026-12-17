// Public configuration for an isolated development app. Never use a production tenant.
const key = (process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || '').trim()
if (key && !/^pk_test_[a-zA-Z0-9_-]+={0,2}$/.test(key)) {
  throw new Error('Use a Clerk development publishable key or leave it empty for review.')
}
const host = key ? Buffer.from(key.slice(8), 'base64url').toString('utf8').replace(/\$$/, '') : ''
if (key && !/^[a-z0-9][a-z0-9.-]*\.clerk\.accounts\.dev$/.test(host)) {
  throw new Error('A Clerk development Frontend API host is required.')
}
const passkeys = Boolean(key) && process.env.EXPO_PUBLIC_CLERK_PASSKEYS === 'enabled'
const appId = 'com.rodrigocarraresi.clavis.pilot'

module.exports = {
  name: 'Clavis Pilot',
  slug: 'clavis-pilot',
  version: '0.1.0',
  scheme: 'clavis-pilot',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'ios'],
  ios: {
    bundleIdentifier: appId,
    supportsTablet: true,
    ...(passkeys ? { associatedDomains: ['webcredentials:' + host] } : {})
  },
  android: {
    package: appId,
    allowBackup: false,
    blockedPermissions: ['android.permission.RECORD_AUDIO','android.permission.CAMERA']
  },
  plugins: [
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['@clerk/expo', { appleSignIn: false }],
    ['expo-local-authentication', { faceIDPermission: 'Unlock your Clavis test wallet on this device.' }],
    ['expo-build-properties', { android: { minSdkVersion: 29 }, ios: { deploymentTarget: '16.4' } }],
    ['expo-localization', { supportedLocales: ['pt-BR', 'en'] }]
  ],
  extra: { passkeys },
  updates: { enabled: false }
}
