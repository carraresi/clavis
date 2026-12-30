import { build } from 'esbuild'
import { mkdir, copyFile } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['app.js'],
  bundle: true,
  minify: true,
  outfile: 'dist/app.js',
  inject: ['./browser.js'],
  define: { global: 'globalThis' },
  alias: {
    'sodium-universal': './wipe.js',
    '@ledgerhq/ledger-bitcoin': './disabled.cjs',
    net: './disabled.cjs',
    tls: './disabled.cjs',
    'node:tls': './disabled.cjs',
  },
})
for (const name of ['index.html', 'style.css', '../web/clavis.svg']) {
  await copyFile(name, 'dist/' + name.split('/').pop())
}
