import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const path = (relative) => new URL(relative, import.meta.url);
const template = await readFile(path('../src/template.html'), 'utf8');
const license = await readFile(path('../node_modules/three/LICENSE'), 'utf8');
const ammo = await readFile(path('../node_modules/three/examples/jsm/libs/ammo.wasm.js'), 'utf8');
const meshopt = await readFile(path('../src/assets/bikes/meshoptimizer-LICENSE.txt'), 'utf8');
const motorcycles = await readFile(path('../src/assets/bikes/CREDITS.txt'), 'utf8');
const cars = await readFile(path('../src/assets/cars/CREDITS.txt'), 'utf8');
const promenade = await readFile(path('../src/assets/promenade-CREDITS.txt'), 'utf8');
const street = await readFile(path('../src/assets/street/CREDITS.txt'), 'utf8');
const market = await readFile(path('../src/assets/market/CREDITS.txt'), 'utf8');
const town = await readFile(path('../src/assets/town/CREDITS.txt'), 'utf8');
const farm = await readFile(path('../src/assets/farm/CREDITS.txt'), 'utf8');
const detours = await readFile(path('../src/assets/detours/CREDITS.txt'), 'utf8');
const wakeup = await readFile(path('../src/assets/beach-wakeup/CREDITS.txt'), 'utf8');
const boatyard = await readFile(path('../src/assets/boatyard/CREDITS.txt'), 'utf8');
const radioStation = await readFile(path('../src/assets/radio-station/CREDITS.txt'), 'utf8');
const kart = await readFile(path('../src/assets/kart/CREDITS.txt'), 'utf8');
const gardens = await readFile(path('../src/assets/gardens/CREDITS.txt'), 'utf8');
const stops = await readFile(path('../src/assets/stops/CREDITS.txt'), 'utf8');
const people = await readFile(path('../src/assets/people/CREDITS.txt'), 'utf8');
const rocketbox = await readFile(path('../src/assets/rocketbox-LICENSE.txt'), 'utf8');
const result = await build({
  entryPoints: [fileURLToPath(path('../src/main.js'))],
  bundle: true,
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.mp3': 'dataurl', '.wasm':'binary' },
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  write: false,
});
const bundle = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('/* AMMO */',()=>ammo)
  .replace('/* LICENSE */', () => `/*\nThree.js\n${license}\nSand textures: Aerial Beach 01 by Rob Tuytel, Poly Haven (CC0 1.0).
Sunset panoramas (cropped and graded), Poly Haven, CC0.
Industrial Sunset 02 by Sergej Majboroda and Jarod Guest: https://polyhaven.com/a/industrial_sunset_02_puresky
Belfast Sunset by Dimitrios Savva, Greg Zaal and Jarod Guest: https://polyhaven.com/a/belfast_sunset_puresky
Road texture: Asphalt 01, Charlotte Baglioni and Dario Barresi, Poly Haven (CC0 1.0).
https://polyhaven.com/a/asphalt_01
Sailing Yacht by Tevy, CC0: https://tevy.dev/models/sailing-yacht
Adapted from LOD2 with a single color atlas and separate furled and raised rigs.
Rowboat by vinish.dev, https://vinish.dev/free-3d-models/boats
Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/
Adapted with stowed oars, a fitted transom, simplified geometry, reduced textures and consolidated materials.
Riders adapted from Microsoft Rocketbox, Male_Adult_11 (MIT).
Motion capture for punches, falls and recovery: Carnegie Mellon University Graphics Lab Motion Capture Database, http://mocap.cs.cmu.edu/ (NSF EIA-0196217). Trials 14_02, 90_18, 140_09 and 140_01, retargeted from codepawl/cmu-mocap-glb.
${people}
${rocketbox}
Motorcycles:
${motorcycles}
Cars:
${cars}
${promenade}
${stops}
${gardens}
${town}
${street}
${market}
${farm}
${detours}
${boatyard}
${wakeup}
${radioStation}
${kart}
Meshoptimizer decoder:
${meshopt}
*/`)
  .replace('/* BUNDLE */', () => bundle);
await mkdir(path('../dist/'), { recursive: true });
await writeFile(path('../dist/Along-the-Coast.html'), html);
