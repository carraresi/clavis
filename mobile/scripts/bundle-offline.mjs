// Bare 1.33.4 doesn't expose module.resolutions to bare-thread. At import,
// bare-worker 4.5.3 tries to repack a nested worker, losing Android's linked
// addons. Defer that step to construction. The offline address lab uses no
// nested workers. Remove this workaround when upgrading the embedded runtime.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
if (process.env.EXPO_PUBLIC_CLAVIS_DEVICE_PILOT !== '1') throw new Error('Offline pilot only')
const file = require.resolve('bare-worker')
const original = readFileSync(file, 'utf8')
if (createHash('sha256').update(original).digest('hex') !==
    '6579c0f32e1d47e33291d9d62068996815de6b3a16fc4aece19e1ca51b5bb0d3') {
  throw new Error('Review bare-worker startup before changing the pinned dependency')
}
const setup = 'const workerSource = Thread.prepare(workerEntry, { shared: true })\nconst workerMount = Thread.mountFor(workerEntry)'
const patched = original.replace(setup, 'let workerSource, workerMount')
  .replace('    this._thread = new Thread(workerSource, {', `    workerSource ??= Thread.prepare(workerEntry, { shared: true })
    workerMount ??= Thread.mountFor(workerEntry)
    this._thread = new Thread(workerSource, {`)
if (patched.includes(setup) || !patched.includes('workerSource ??=')) throw new Error('Worker patch failed')

// Only change the isolated npm ci copy for the duration of bundle generation.
try {
  writeFileSync(file, patched)
  const result = spawnSync('npm', ['run', 'wdk:bundle'], { stdio: 'inherit' })
  if (result.status !== 0) throw result.error || new Error('WDK bundle failed')
} finally {
  writeFileSync(file, original)
}
// WDK compacts the source and renames variables. Check the actual order in
// the packaged module without depending on whitespace or local names.
const Bundle = require('bare-bundle')
const wrapper = readFileSync('wdk/generated/worklet.bundle.js', 'utf8')
const bundle = Bundle.from(JSON.parse(wrapper.replace(/^module\.exports\s*=\s*/, '').replace(/;?\s*$/, '')))
const worker = bundle.read('/node_modules/bare-worker/index.js').toString()
const constructor = worker.indexOf('constructor(')
const prepare = worker.indexOf('.prepare(')
const mount = worker.indexOf('.mountFor(')
console.log('Nested worker offsets', { constructor, prepare, mount })
if (constructor < 0 || prepare <= constructor || mount <= constructor) {
  throw new Error('Unexpected nested worker initialization in the generated bundle')
}
