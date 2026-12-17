// Run on a freshly generated Android tree for the disposable offline lab only.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import config from '../app.config.js'

if (!config.extra.offline || config.android.package !== 'com.rodrigocarraresi.clavis.pilot.offline') {
  throw new Error('Expected the offline lab build')
}
const gradle = 'android/app/build.gradle'
const body = readFileSync(gradle, 'utf8')
const release = body.indexOf('release {', body.indexOf('buildTypes {'))
if (release < 0 || !body.includes(config.android.package)) throw new Error('Unexpected Expo template')
const signing = 'signingConfig signingConfigs.debug'
if (body.slice(release).split(signing).length !== 2) throw new Error('Inspect the Android release signing configuration')
writeFileSync(gradle, body.slice(0, release) + body.slice(release).replace(signing, '// Sign the final APK outside Gradle.'))

// Supply the Clavis key as a native adaptive launcher icon.
const res = 'android/app/src/main/res'
mkdirSync(res + '/mipmap-anydpi-v26', { recursive: true })
for (const name of ['ic_launcher', 'ic_launcher_round']) {
  writeFileSync(res + '/mipmap-anydpi-v26/' + name + '.xml', `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@drawable/lab_surface"/>
  <foreground android:drawable="@drawable/lab_key"/>
</adaptive-icon>`)
}
writeFileSync(res + '/drawable/lab_surface.xml', `<shape xmlns:android="http://schemas.android.com/apk/res/android">
  <solid android:color="#103E32"/>
</shape>`)
writeFileSync(res + '/drawable/lab_key.xml', `<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="@android:color/transparent" android:strokeColor="#D3F596"
    android:strokeWidth="5.5" android:strokeLineJoin="round" android:strokeLineCap="round"
    android:pathData="M53,63 A10.5,10.5 0,1 1,32,63 A10.5,10.5 0,1 1,53,63 M50,55 L69,36 L76,43 M61,44 L66,49"/>
</vector>`)


// Only the offline Android test package includes the system document adapter.
const java = 'android/app/src/main/java/'
const application = java + config.android.package.replaceAll('.', '/') + '/MainApplication.kt'
const original = readFileSync(application, 'utf8')
const packages = 'PackageList(this).packages.apply {'
if (original.split(packages).length !== 2) throw new Error('Inspect native package registration')
mkdirSync(java + 'com/clavis/lab', { recursive: true })
for (const file of ['BackupPackage.java', 'BackupEnvelope.java']) {
  writeFileSync(java + 'com/clavis/lab/' + file, readFileSync('android-backup/' + file))
}
writeFileSync(application, original.replace(packages, packages + '\n          add(com.clavis.lab.BackupPackage())'))
