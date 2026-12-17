// Проверка моделей без зависимостей: node tests/check_models.mjs
// - у каждой модели есть .blend, GLB, web.glb, метаданные, шаблоны, превью;
// - у мешей с печатными материалами есть UV (TEXCOORD_0) — и в исходном, и в оптимизированном GLB;
// - зоны поверхностей лежат внутри холста, развёртка содержит линии реза.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) failed++;
};

function glbJson(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
}

function printMeshesHaveUV(file, meta) {
  const j = glbJson(file);
  const printMats = new Set(Object.entries(meta.materials).filter(([, m]) => m.role === 'print').map(([n]) => n));
  const bad = [];
  let n = 0;
  for (const m of j.meshes)
    for (const p of m.primitives) {
      const name = j.materials?.[p.material]?.name;
      if (!printMats.has(name)) continue;
      n++;
      if (!('TEXCOORD_0' in p.attributes)) bad.push(`${m.name}/${name}`);
    }
  return { n, bad };
}

for (const f of fs.readdirSync(path.join(root, 'models')).filter((x) => x.endsWith('.json'))) {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'models', f), 'utf8'));
  const id = meta.id;
  console.log(`\n# ${id}`);
  ok(fs.existsSync(path.join(root, 'blender', `${id}.blend`)), '.blend есть');
  for (const ext of ['glb', 'web.glb']) ok(fs.existsSync(path.join(root, 'models', `${id}.${ext}`)), `${id}.${ext} есть`);
  const web = path.join(root, 'models', `${id}.web.glb`);
  if (fs.existsSync(web)) {
    const { n, bad } = printMeshesHaveUV(web, meta);
    ok(n > 0 && bad.length === 0, `печатные меши web.glb с UV (${n}) ${bad.join(', ')}`);
  }
  const opt = path.join(root, 'website', 'public', 'assets', 'models', `${id}.glb`);
  if (fs.existsSync(opt)) {
    const { n, bad } = printMeshesHaveUV(opt, meta);
    ok(n > 0 && bad.length === 0, `печатные меши оптимизированного GLB с UV (${n}) ${bad.join(', ')}`);
  }
  for (const s of meta.surfaces) {
    const { width: W, height: H } = s.canvas;
    ok(s.dieline.cut.length > 0, `${s.id}: есть линия реза`);
    ok(s.zones.every((z) => z.center[0] >= 0 && z.center[0] <= W && z.center[1] >= 0 && z.center[1] <= H), `${s.id}: зоны внутри холста ${W}×${H} мм`);
    for (const k of ['uvtest', 'mask', 'brand']) ok(fs.existsSync(path.join(root, 'templates', id, `${s.id}_${k}.png`)), `${s.id}: шаблон ${k}`);
  }
  for (const v of ['white', 'brand']) ok(fs.existsSync(path.join(root, 'models', 'previews', `${id}_${v}.webp`)), `превью ${v}`);
}
console.log(failed ? `\n${failed} проверок не прошло` : '\nвсе проверки пройдены');
process.exit(failed ? 1 : 0);
