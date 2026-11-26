import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const path = (relative) => new URL(relative, import.meta.url);
const template = await readFile(path('../src/template.html'), 'utf8');
const license = await readFile(path('../node_modules/three/LICENSE'), 'utf8');
const rocketbox = await readFile(path('../src/assets/rocketbox-LICENSE.txt'), 'utf8');
const result = await build({
  entryPoints: [fileURLToPath(path('../src/main.js'))],
  bundle: true,
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.bin': 'binary' },
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  write: false,
});
const bundle = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('/* LICENSE */', () => `/*\nThree.js\n${license}\nSand textures: Aerial Beach 01 by Rob Tuytel, Poly Haven (CC0 1.0).
Textile maps: Rough Linen and Denim Fabric 06, Poly Haven (CC0 1.0).
Derived Rider head and hair: Microsoft Rocketbox, Male_Adult_01 (MIT).
${rocketbox}
*/`)
  .replace('/* BUNDLE */', () => bundle);
await mkdir(path('../dist/'), { recursive: true });
await writeFile(path('../dist/Along-the-Coast.html'), html);
