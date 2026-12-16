import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const read = file => readFile(new URL('../web/' + file, import.meta.url), 'utf8');
const hash = source => "'sha256-" + createHash('sha256').update(source).digest('base64') + "'";

// The portable edition uses the same fixed set of modules as the local server.
// Keep this order in sync with the named imports in the web modules.
const files = [
  'locales/en.js', 'locales/pt-BR.js', 'locales/wallet-en.js', 'locales/wallet-pt-BR.js',
  'locales/journey.js', 'practice.js', 'wallet.js', 'journey.js', 'icons.js', 'view.js', 'mobile.js', 'journey-view.js', 'main.js',
];

export async function standalone() {
  const sources = await Promise.all(files.map(read));
  const body = sources.map(source => source
    .replace(/^import \{[^}]+\} from '[^']+';\n/gm, '')
    .replace(/^export (?=(const|function) )/gm, '')
  ).join('\n');
  const js = "'use strict';\n(() => {\n" + body + '\n})();';
  new Script(js);
  const css = await read('styles.css');
  const image = Buffer.from(await read('clavis.svg')).toString('base64');
  return (await read('index.html'))
    .replace("script-src 'self'", 'script-src ' + hash(js))
    .replace("style-src 'self'", 'style-src ' + hash(css))
    .replace("img-src 'self'", 'img-src data:')
    .replace('./clavis.svg', 'data:image/svg+xml;base64,' + image)
    .replace('<link rel="stylesheet" href="./styles.css">', () => `<style>${css}</style>`)
    .replace('<script type="module" src="./main.js"></script>', '')
    .replace('</body>', () => `<script>${js}</script>\n</body>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = new URL('../dist/', import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('Clavis.html', folder), await standalone());
  console.log('Created dist/Clavis.html');
}
