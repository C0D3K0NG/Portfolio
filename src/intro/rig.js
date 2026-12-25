// The hero's resting skeleton in metres (relaxed arms, facing +z).
// Shared by the page and by scripts/sculpt.mjs.
const left = {
  clL: [0.03, 1.455, 0.01], shL: [0.188, 1.45, -0.012], elL: [0.385, 1.232, -0.022], haL: [0.562, 1.046, 0.01],
  hipL: [0.095, 0.93, 0], knL: [0.115, 0.5, 0.014], ftL: [0.125, 0.085, -0.024], toL: [0.142, 0.045, 0.125],
};
export const REST = { pelvis: [0, 0.96, 0], spine: [0, 1.1, 0], chest: [0, 1.24, 0], neck: [0, 1.5, 0], head: [0, 1.64, 0.005], ...left };
for (const k in left) REST[k.slice(0, -1) + 'R'] = [-left[k][0], left[k][1], left[k][2]];

const tip = (a, b, len) => {
  const d = b.map((v, i) => v - a[i]);
  const l = Math.hypot(...d);
  return b.map((v, i) => v + (d[i] / l) * len);
};
const bone = (name, from, a, b, r, side) => ({ name, from, a, b, r, side });
// r: how far each bone's influence reaches
export const BONES = [
  bone('pelvis', 'pelvis', [0, 0.93, 0], [0, 1.03, 0], 0.16),
  bone('spine', 'spine', [0, 1.1, 0], [0, 1.19, 0], 0.15),
  bone('chest', 'chest', [0, 1.26, 0], [0, 1.47, 0], 0.17),
  bone('head', 'neck', [0, 1.56, 0], [0, 1.72, 0], 0.13),
  ...['L', 'R'].flatMap((s) => [
    bone('clav' + s, 'cl' + s, tip(REST['sh' + s], REST['cl' + s], -0.09), REST['sh' + s], 0.075, s),
    bone('upper' + s, 'sh' + s, REST['sh' + s], REST['el' + s], 0.085, s),
    bone('fore' + s, 'el' + s, REST['el' + s], REST['ha' + s], 0.08, s),
    bone('hand' + s, 'ha' + s, REST['ha' + s], tip(REST['el' + s], REST['ha' + s], 0.15), 0.07, s),
    bone('thigh' + s, 'hip' + s, REST['hip' + s], REST['kn' + s], 0.115, s),
    bone('shin' + s, 'kn' + s, REST['kn' + s], REST['ft' + s], 0.1, s),
    bone('foot' + s, 'ft' + s, [REST['ft' + s][0], 0.05, -0.02], REST['to' + s], 0.075, s),
  ]),
];
