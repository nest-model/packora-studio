// Синхронизация ассетов из корня проекта в website/public/assets.
// - GLB (веб-версии) оптимизируются: квантизация + сжатие EXT_meshopt_compression.
// - Метаданные моделей, текстуры материалов, превью и рендеры копируются.
// Скрипт идемпотентен и используется локально и в GitHub Actions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const out = path.resolve(here, '..', 'public', 'assets');

const dirs = {
  models: path.join(root, 'models'),
  textures: path.join(root, 'textures', 'web'),
  previews: path.join(root, 'models', 'previews'),
  renders: path.join(root, 'renders', 'web'),
};

function ensure(p) {
  fs.mkdirSync(p, { recursive: true });
}

function newer(src, dst) {
  if (!fs.existsSync(dst)) return true;
  return fs.statSync(src).mtimeMs > fs.statSync(dst).mtimeMs;
}

function copyDir(src, dst, filter = () => true) {
  if (!fs.existsSync(src)) return 0;
  ensure(dst);
  let n = 0;
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f);
    const d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) {
      n += copyDir(s, d, filter);
      continue;
    }
    if (!filter(f)) continue;
    if (newer(s, d)) fs.copyFileSync(s, d);
    n++;
  }
  return n;
}

async function main() {
  ensure(path.join(out, 'models'));
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

  const index = [];
  for (const f of fs.readdirSync(dirs.models).sort()) {
    if (!f.endsWith('.json')) continue;
    const id = f.replace(/\.json$/, '');
    const meta = JSON.parse(fs.readFileSync(path.join(dirs.models, f), 'utf8'));
    const glbSrc = path.join(dirs.models, `${id}.web.glb`);
    if (!fs.existsSync(glbSrc)) continue;
    const glbDst = path.join(out, 'models', `${id}.glb`);
    if (newer(glbSrc, glbDst)) {
      const doc = await io.read(glbSrc);
      await doc.transform(
        dedup(),
        // UV нужны для печатной текстуры, хотя в web.glb материалы без картинок
        prune({ keepAttributes: true, keepLeaves: false }),
        weld(),
        quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }),
        meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
      );
      await io.write(glbDst, doc);
      const a = fs.statSync(glbSrc).size;
      const b = fs.statSync(glbDst).size;
      console.log(`model ${id}: ${(a / 1024).toFixed(0)} KB → ${(b / 1024).toFixed(0)} KB`);
    }
    fs.copyFileSync(path.join(dirs.models, f), path.join(out, 'models', f));
    if (meta.ready !== false) index.push(id);
  }
  fs.writeFileSync(path.join(out, 'models', 'index.json'), JSON.stringify({ models: index }, null, 2));

  const t = copyDir(dirs.textures, path.join(out, 'textures'), (f) => /\.(jpe?g|png|webp)$/i.test(f));
  const p = copyDir(dirs.previews, path.join(out, 'previews'), (f) => /\.(webp|jpe?g|png)$/i.test(f));
  const r = copyDir(dirs.renders, path.join(out, 'renders'), (f) => /\.(webp|jpe?g)$/i.test(f));
  console.log(`assets: ${index.length} models, ${t} textures, ${p} previews, ${r} renders`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
