// Smooth mode: the same sharp picture with less fine detail, for computers that cannot keep up.
// The heavy materials have a light twin. It is built the first time it is wanted, in the background, so switching never stalls.
export const easy = { value: 0 };
const twins = new Map(), full = new Map();
export function twin(material, light) { twins.set(material, light); full.set(light, material); return material; }

function swap(scenes, from) {
  for (const s of scenes) s.traverse((o) => { if (from.has(o.material)) o.material = from.get(o.material); });
}
// Builds the light materials for these [scene, camera] pairs
export async function prepare(renderer, pairs, target) {
  const scenes = pairs.map(([s]) => s), was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  swap(scenes, twins);
  const built = pairs.map(([s, c]) => renderer.compileAsync(s, c));
  swap(scenes, full);
  renderer.setRenderTarget(was);
  await Promise.all(built);
}
export function dress(pairs, on) {
  easy.value = on ? 1 : 0;
  swap(pairs.map(([s]) => s), on ? twins : full);
}
