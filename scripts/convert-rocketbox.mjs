// Converts Microsoft Rocketbox avatars (MIT, https://github.com/microsoft/Microsoft-Rocketbox)
// from FBX + 2048px TGA into compact GLB files for the classroom audience.
// usage: node scripts/convert-rocketbox.mjs <rocketbox-download-dir> [size=1024]
// The download dir holds one folder per avatar containing <Name>.fbx and its .tga textures.
// Textures are resized with macOS `sips`; the FBX is loaded with three's FBXLoader in headless
// Chrome and re-exported with GLTFExporter (JPEG textures, no specular maps).
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve(process.argv[2]);
const size = Number(process.argv[3] || 1024);
const outDir = path.resolve('src/assets/students');
fs.mkdirSync(outDir, { recursive: true });
const three = path.resolve('node_modules/three');
const avatars = fs.readdirSync(src).filter((d) => fs.existsSync(path.join(src, d, d + '.fbx')));

const b = await chromium.launch({ channel: 'chrome' });
for (const name of avatars) {
  const dir = path.join(src, name), work = path.join(dir, 'jpg');
  fs.mkdirSync(work, { recursive: true });
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.tga') && !f.includes('specular'))) {
    const out = path.join(work, f.replace('.tga', '.jpg'));
    if (!fs.existsSync(out)) execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', String(size), path.join(dir, f), '--out', out], { stdio: 'ignore' });
  }
  const p = await b.newPage();
  p.on('pageerror', (e) => console.error(name, e.message));
  await p.route('http://convert.local/**', (route) => {
    const u = decodeURIComponent(new URL(route.request().url()).pathname);
    let file;
    if (u === '/index.html') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"http://convert.local/three/build/three.module.js","three/addons/":"http://convert.local/three/examples/jsm/"}}</script>' });
    if (u.startsWith('/three/')) file = path.join(three, u.slice(7));
    else if (u === '/model.fbx') file = path.join(dir, name + '.fbx');
    else file = path.join(work, path.basename(u.replace(/\\/g, '/')).replace(/\.tga$/i, '.jpg'));
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream';
    route.fulfill({ body: fs.readFileSync(file), contentType: type });
  });
  await p.goto('http://convert.local/index.html');
  const b64 = await p.evaluate(async () => {
    const T = await import('three');
    const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const manager = new T.LoadingManager();
    manager.setURLModifier((u) => (u.includes('model.fbx') ? u : 'http://convert.local/tex/' + encodeURIComponent(u.split(/[\\/]/).pop())));
    const obj = await new FBXLoader(manager).loadAsync('http://convert.local/model.fbx');
    // FBXLoader picks its TGA decoder from the original file name, so bind the resized JPEGs by material name
    const tl = new T.TextureLoader(), cache = {};
    const load = (n) => (cache[n] ||= tl.loadAsync('http://convert.local/tex/' + n + '.jpg').catch(() => null));
    const meshes = []; obj.traverse((o) => o.isMesh && meshes.push(o));
    for (const o of meshes) {
      o.material = await Promise.all([].concat(o.material).map(async (m) => {
        const map = await load(m.name + '_color'), normalMap = await load(m.name + '_normal');
        if (map) map.colorSpace = T.SRGBColorSpace;
        for (const t of [map, normalMap]) if (t) t.userData.mimeType = 'image/jpeg';
        return new T.MeshStandardMaterial({ name: m.name, map, normalMap, roughness: 0.7 });
      }));
      if (o.material.length === 1) o.material = o.material[0];
    }
    const glb = await new GLTFExporter().parseAsync(obj, { binary: true, animations: [] });
    let s = ''; const u8 = new Uint8Array(glb);
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const file = path.join(outDir, name.toLowerCase() + '.glb');
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  console.log(name, (fs.statSync(file).size / 1048576).toFixed(2), 'MiB');
  await p.close();
}
await b.close();
fs.copyFileSync(path.join(src, 'LICENSE'), path.join(outDir, 'LICENSE-Rocketbox.txt'));
