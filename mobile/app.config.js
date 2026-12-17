// The offline recovery lab, account pilot and screen review are separate builds.
const key = (process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || '').trim()
const offline = process.env.EXPO_PUBLIC_CLAVIS_DEVICE_PILOT === '1'
if (offline && key) throw new Error('The offline pilot does not accept account keys.')
if (key && !/^pk_test_[a-zA-Z0-9_-]+={0,2}$/.test(key)) {
  throw new Error('Use a Clerk development publishable key or leave it empty for review.')
}
const decoded = key ? Buffer.from(key.slice(8), 'base64url').toString('utf8') : ''
const host = decoded.slice(0, -1)
if (key && (!decoded.endsWith('$') || !/^[a-z0-9][a-z0-9-]*\.clerk\.accounts\.dev$/.test(host))) {
  throw new Error('A Clerk development Frontend API host is required.')
}
const passkeys = Boolean(key) && process.env.EXPO_PUBLIC_CLERK_PASSKEYS === 'enabled'
const appId = 'com.rodrigocarraresi.clavis.pilot'
const camera = offline || Boolean(key)

module.exports = {
  name: offline ? 'Clavis Lab' : 'Clavis Pilot',
  slug: 'clavis-pilot',
  version: '0.2.0',
  scheme: offline ? 'clavis-lab' : 'clavis-pilot',
  userInterfaceStyle: 'automatic',
  platforms: ['android', 'ios'],
  ios: {
    bundleIdentifier: offline ? appId + '.offline' : appId,
    supportsTablet: true,
    ...(passkeys ? { associatedDomains: ['webcredentials:' + host] } : {})
  },
  android: {
    versionCode: 2,
    package: offline ? appId + '.offline' : appId,
    allowBackup: false,
    blockedPermissions: [
      'android.permission.RECORD_AUDIO', 'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.SYSTEM_ALERT_WINDOW',
      ...(!camera ? ['android.permission.CAMERA'] : []),
      ...(offline ? ['android.permission.READ_MEDIA_IMAGES', 'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'] : [])
    ]
  },
  plugins: [
    ['expo-secure-store', { configureAndroidBackup: false }],
    ...(offline ? [] : [['@clerk/expo', { appleSignIn: false }]]),
    ['expo-local-authentication', { faceIDPermission: 'Unlock your Clavis test wallet on this device.' }],
    ['expo-camera', { cameraPermission: camera ? 'Scan a Clavis test backup from your other phone.' : false,
      microphonePermission: false, recordAudioAndroid: false, barcodeScannerEnabled: camera }],
    ['expo-build-properties', { android: { minSdkVersion: 29, useLegacyPackaging: offline }, ios: { deploymentTarget: '16.4' } }],
    ['expo-localization', { supportedLocales: ['pt-BR', 'en'] }]
  ],
  extra: { passkeys, offline },
  updates: { enabled: false }
}
