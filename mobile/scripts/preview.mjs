import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const output = new URL('dist/review/', root)
const { outputFiles, metafile } = await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['web.tsx'],
  outfile: 'dist/review/app.js',
  platform: 'browser',
  target: ['es2020'],
  bundle: true,
  minify: true,
  write: false,
  metafile: true,
  alias: { 'react-native': 'react-native-web' },
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
  // React Native Web cancels active springs via global.cancelAnimationFrame.
  define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"', __DEV__: 'false' }
})

// Review is a standalone UI. Reject even tree-shaken native or account imports.
const allowed = new Set([
  'qrcode-generator', 'react', 'react-dom', 'react-native-svg', 'react-native-web', 'react-native-safe-area-context',
  '@babel/runtime', '@react-native/assets-registry', '@react-native/normalize-colors',
  'css-in-js-utils', 'fbjs', 'hyphenate-style-name', 'inline-style-prefixer', 'memoize-one', 'nullthrows',
  'postcss-value-parser', 'scheduler', 'styleq'
])
for (const path of Object.keys(metafile.inputs)) {
  const ui = /^(?:web\.tsx|Preview\.tsx|auth\/SignInPanel\.tsx|ui\/.*\.tsx?)$/.test(path)
  const [name, subpath] = path.split('node_modules/').at(-1).split('/')
  const dependency = path.startsWith('node_modules/') && allowed.has(name.startsWith('@') ? name + '/' + subpath : name)
  if ((!ui && !dependency) || /\.(native|ios|android)\./.test(path)) {
    throw new Error('Unexpected review dependency: ' + path)
  }
}
if (outputFiles.length !== 1 || Object.values(metafile.outputs).some(file => file.imports.length)) {
  throw new Error('Expected a standalone review bundle')
}

const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
  <title>Clavis · Prévia</title>
  <style>
    :root {
      color-scheme: light dark;
      --canvas: #eff2ec;
      --paper: #fffefa;
      --border: #16352920;
      --shadow: #112c2314;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --canvas: #071411;
        --paper: #132620;
        --border: #efffef26;
        --shadow: #0005;
      }
    }
    body {
      margin: 0;
      background: var(--canvas);
      font-family: system-ui, -apple-system, sans-serif;
    }
    #root {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      max-width: 460px;
      height: 100vh;
      height: 100dvh;
      margin: auto;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      background: var(--paper);
    }
    @media (min-width: 461px) {
      #root {
        border-inline: 1px solid var(--border);
        box-shadow: 0 12px 48px var(--shadow);
      }
    }
  </style>
  <script defer src="./app.js"></script>
</head>
<body><main id="root"></main></body>
</html>
`
await mkdir(output, { recursive: true })
await writeFile(new URL('app.js', output), outputFiles[0].contents)
await writeFile(new URL('index.html', output), html)
console.log('Preview built in dist/review/')
