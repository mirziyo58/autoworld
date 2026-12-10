// Khronos "Car Concept" (CC BY 4.0) → game-ready GLB: no transmission pass, no Khronos logos, one paint variant, simplified, meshopt
// usage: node prepare-car.mjs CarConcept.glb out.glb <tmp dir>
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, reorder, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
// usage: node prepare-car.mjs CarConcept.glb out.glb <tmp dir> [simplify ratio = 0.5] [max texture = 1024]
const [, , inp, out, tmp = '.', ratioArg = '0.5', texArg = '1024'] = process.argv;
const RATIO = Number(ratioArg), TEX = Number(texArg);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(inp);
const root = doc.getRoot();
for (const ext of root.listExtensionsUsed()) if (/variants|transmission|volume|iridescence/.test(ext.extensionName)) ext.dispose();
for (const m of root.listMaterials()) {
  const tex = m.getBaseColorTexture();
  const tn = tex ? tex.getName() + ' ' + tex.getURI() : '';
  if (/khronos/i.test(tn) || /khronos/i.test(m.getName())) { m.setBaseColorTexture(null).setAlphaMode('BLEND').setBaseColorFactor([0, 0, 0, 0]); console.log('logo material hidden:', JSON.stringify(m.getName())); }
  if (/^glass$/i.test(m.getName())) m.setAlphaMode('BLEND').setBaseColorFactor([0.03, 0.045, 0.05, 0.42]).setRoughnessFactor(0.04).setMetallicFactor(0.2).setDoubleSided(false);
}
let k = 0;
for (const t of root.listTextures()) {
  const s = t.getSize();
  if (s && Math.max(...s) > TEX) {
    const ext = t.getMimeType().includes('png') ? 'png' : 'jpg', f = `${tmp}/_t${k++}.${ext}`;
    writeFileSync(f, t.getImage());
    execFileSync('python3', ['-c', `from PIL import Image; im=Image.open('${f}'); im=im.resize((${TEX},${TEX}), Image.LANCZOS); im.save('${f}', optimize=True)`]);
    t.setImage(readFileSync(f));
  }
}
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: RATIO < 0.4 ? 0.006 : 0.0015 }), prune(), dedup(), reorder({ encoder: MeshoptEncoder }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
let tris = 0;
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? 0) / 3;
const b = getBounds(root.listScenes()[0]);
console.log('tris', Math.round(tris), 'bounds', b.min.map((v) => v.toFixed(2)), b.max.map((v) => v.toFixed(2)));
console.log('materials:', root.listMaterials().map((m) => m.getName()).join(' | '));
await io.write(out, doc);
