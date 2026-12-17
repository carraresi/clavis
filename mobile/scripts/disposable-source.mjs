// Emit a disposable test record only through the private pipe to the emulator driver.
import { fstatSync } from 'node:fs'
import WDK from '@tetherto/wdk'
import { transport } from './qr-transfer.mjs'
import { phone } from '../wdk/phone-fixture.mjs'
import { makeTestBackup } from '../wdk/recovery.ts'

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CLAVIS_CHECK !== 'restore' ||
    !isPrivatePipe()) throw new Error('Requires the CI test pipe')

function isPrivatePipe () {
  const pipe = fstatSync(1)
  return pipe.isFIFO() || pipe.isSocket()
}

const backup = transport(await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, () => true))
process.stdout.write(JSON.stringify([backup.reference, backup.copy.slice(7), backup.key.slice(7)]))
