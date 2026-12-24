// The monitor in the opening shot: an editor he types into until the thunder hits,
// then the output of what he left running. The words live in src/content.js.
import * as THREE from 'three';
import { content } from '../content.js';
import { clamp } from './util.js';

const W = 1216, H = 704, LINE = 44, TOP = 66, LEFT = 86;
const INK = { plain: '#c9d8f0', word: '#7fa8e8', text: '#ffb454', note: '#6f86ab', call: '#7fd6c8', gutter: '#3f5170' };
const TOKENS = /(\/\/.*$)|('[^']*')|\b(import|from|const|while|if|await|null)\b|(\w+)(?=\()|([^'\w/]+|\w+|.)/g;

export function createScreen() {
  const { file, status } = content.screen;
  const fill = (s) => s.replaceAll('{name}', content.name);
  const code = content.screen.code.map(fill), output = content.screen.output.map(fill);
  const total = code.reduce((n, l) => n + l.length + 1, 0);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d', { willReadFrequently: true }); // kept in main memory: far quicker to hand over each time
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const font = (px) => (x.font = `${px}px ui-monospace, Consolas, Menlo, "DejaVu Sans Mono", monospace`);

  // Beside the code, a web is spun strand by strand as he types. His eyes open in it at the end.
  function web(done, awake) {
    const cx = 985, cy = 284, n = 11, rings = 6, parts = n + n * rings, reach = parts * done;
    const at = (i, r) => { const a = (i / n) * Math.PI * 2 - 1.45 + 0.09 * Math.sin(i * 5); return [cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r]; };
    x.lineCap = 'round';
    for (let i = 0; i < Math.min(n, reach); i++) {
      x.strokeStyle = '#8fa9cf'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(...at(i, 200)); x.stroke();
    }
    for (let j = 0; j < reach - n; j++) {
      const ring = Math.floor(j / n), r = 30 + ring * 31, i = j % n, a = at(i, r), b = at(i + 1, r);
      x.strokeStyle = ring === 3 ? '#ff4b55' : ring === 5 ? '#4f7dff' : '#7690b8'; x.lineWidth = 3;
      x.beginPath(); x.moveTo(...a); x.quadraticCurveTo(cx + ((a[0] + b[0]) / 2 - cx) * 0.82, cy + ((a[1] + b[1]) / 2 - cy) * 0.82, ...b); x.stroke();
    }
    if (!awake) return;
    x.fillStyle = '#0a1220'; x.beginPath(); x.ellipse(cx, cy, 74, 88, 0, 0, 7); x.fill();
    x.fillStyle = '#f2f7ff'; x.shadowColor = '#cfe2ff'; x.shadowBlur = 22;
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(cx + s * 9, cy + 26);
      x.quadraticCurveTo(cx + s * 12, cy - 18, cx + s * 54, cy - 36);
      x.quadraticCurveTo(cx + s * 58, cy + 16, cx + s * 9, cy + 26); x.fill();
    }
    x.shadowBlur = 0;
  }

  function draw(typed, lines, caret) {
    x.fillStyle = '#0a1220'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#070d18'; x.fillRect(0, 0, W, 48);
    x.fillStyle = '#0f1b30'; x.fillRect(0, 0, 440, 48);
    x.fillStyle = '#ffa630'; x.fillRect(0, 0, 440, 3);
    x.textBaseline = 'middle';
    font(25); x.fillStyle = INK.plain; x.fillText(file, 26, 26);
    x.beginPath(); x.arc(408, 25, 6, 0, 7); x.fill(); // unsaved
    font(33);
    const cw = x.measureText('0').width;
    let left = typed, at = [0, 0];
    code.forEach((line, i) => {
      const y = TOP + LINE * (i + 0.5);
      if (left < 0) return;
      x.fillStyle = INK.gutter; x.textAlign = 'right'; x.fillText(i + 1, 58, y); x.textAlign = 'left';
      const shown = line.slice(0, left);
      // Colour by the whole line, so words do not change colour while being typed
      for (const m of line.matchAll(TOKENS)) {
        x.fillStyle = m[1] ? INK.note : m[2] ? INK.text : m[3] ? INK.word : m[4] ? INK.call : INK.plain;
        x.fillText(shown.slice(m.index, m.index + m[0].length), LEFT + m.index * cw, y);
      }
      at = [LEFT + shown.length * cw, y];
      left -= line.length + 1;
    });
    if (caret && !lines) { x.fillStyle = '#ffa630'; x.fillRect(at[0] + 2, at[1] - 18, 4, 36); }
    web(typed / total, lines > 1);
    x.fillStyle = '#070d18'; x.fillRect(0, 518, W, 144);
    x.fillStyle = '#1b2a45'; x.fillRect(0, 518, W, 2);
    font(29);
    output.slice(0, lines).forEach((line, i) => {
      x.fillStyle = line[0] === '$' ? INK.plain : line[0] === '!' ? INK.text : INK.call;
      x.fillText(line, 26, 546 + i * 42);
    });
    x.fillStyle = '#16304f'; x.fillRect(0, 664, W, 40);
    font(22); x.fillStyle = '#a9c2e6';
    x.fillText(status[0], 26, 685);
    x.textAlign = 'center'; x.fillText(status[1], W / 2, 685);
    x.textAlign = 'right'; x.fillText(status[2], W - 26, 685); x.textAlign = 'left';
    texture.needsUpdate = true;
  }

  let was = '';
  return {
    texture,
    // Driven by the film clock and redrawn only when something changes
    update(t) {
      // Bursts and pauses, like real typing; the last key lands with the thunder
      const k = clamp((t - 0.3) / 3.6);
      const typed = Math.ceil(total * (0.42 + 0.58 * clamp(k + 0.018 * Math.sin(k * 31) * (1 - k))) / 2) * 2; // two keys at a time
      const lines = t > 5.75 ? 3 : t > 5.5 ? 2 : t > 5.2 ? 1 : 0;
      const caret = k < 1 || Math.sin(t * 7) > 0;
      const now = typed + '|' + lines + '|' + (caret && !lines);
      if (now === was) return;
      was = now;
      draw(typed, lines, caret);
    },
  };
}
