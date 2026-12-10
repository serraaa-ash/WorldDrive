// Compara los .glb originales con los comprimidos: mismas mallas, mismos materiales y texturas idénticas byte a byte.
import { readFileSync, readdirSync } from 'node:fs';
const [orig, comp] = process.argv.slice(2);
const leer = (p) => {
  const b = readFileSync(p); const l = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + l).toString());
  const bin = b.subarray(20 + l + 8); const imgs = (j.images || []).map((im) => {
    const v = j.bufferViews[im.bufferView]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).toString('base64');
  });
  return { j, imgs, size: b.length };
};
let mal = false;
for (const f of readdirSync(orig).filter((x) => x.endsWith('.glb'))) {
  const a = leer(`${orig}/${f}`), b = leer(`${comp}/${f}`);
  const prims = (j) => j.meshes.map((m) => m.primitives.length).join(',');
  const ok = a.j.meshes.length === b.j.meshes.length && prims(a.j) === prims(b.j) && a.j.materials.length === b.j.materials.length
    && a.imgs.length === b.imgs.length && a.imgs.every((x) => b.imgs.includes(x));
  console.log(`${f}: ${(a.size / 1e6).toFixed(1)} MB -> ${(b.size / 1e6).toFixed(1)} MB  ${ok ? 'OK (texturas idénticas)' : 'DIFERENTE'}`);
  if (!ok) mal = true;
}
if (mal) process.exit(1);
