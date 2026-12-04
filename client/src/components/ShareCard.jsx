import { useEffect, useRef, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { getSprite } from '../pixel/sprites.js';
import { Modal } from './ui.jsx';
import { costPerServing, effortIndex } from '../lib/recipeMath.js';
import { USERS } from '../data/meta.js';

const W = 1080;
const H = 1920;

function drawSprite(ctx, name, x, y, size) {
  const { grid, colours } = getSprite(name);
  const p = size / 16;
  grid.forEach((row, gy) => {
    [...row].forEach((ch, gx) => {
      if (ch === '.' || !colours[ch]) return;
      ctx.fillStyle = colours[ch];
      ctx.fillRect(Math.round(x + gx * p), Math.round(y + gy * p), Math.ceil(p), Math.ceil(p));
    });
  });
}

function pixelBox(ctx, x, y, w, h, fill, b = 12) {
  ctx.fillStyle = '#3b2a2a';
  ctx.fillRect(x + b, y, w - 2 * b, h);
  ctx.fillRect(x, y + b, w, h - 2 * b);
  ctx.fillStyle = fill;
  ctx.fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
}

function wrap(ctx, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

async function render(canvas, { recipe, mode, photo, author }) {
  await Promise.all([document.fonts?.load('700 80px "Pixelify Sans"'), document.fonts?.load('800 40px Nunito')]).catch(() => {});
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  // background with dots
  ctx.fillStyle = '#fff3dc';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f3dcb5';
  for (let y = 20; y < H; y += 48) for (let x = 20; x < W; x += 48) ctx.fillRect(x, y, 8, 8);

  // header
  ctx.fillStyle = '#3b2a2a';
  ctx.font = '700 64px "Pixelify Sans", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(mode === 'made' ? 'I MADE THIS!' : 'TRY THIS RECIPE', W / 2, 170);
  drawSprite(ctx, 'sparkle', 110, 100, 96);
  drawSprite(ctx, 'sparkle', W - 206, 100, 96);

  // main art frame
  pixelBox(ctx, 90, 240, W - 180, 820, recipe.colour || '#ffe9c2', 14);
  if (photo) {
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = photo; });
    if (img) {
      const fw = W - 180 - 56; const fh = 820 - 56;
      const s = Math.max(fw / img.width, fh / img.height);
      const sw = fw / s; const sh = fh / s;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 118, 268, fw, fh);
      ctx.imageSmoothingEnabled = false;
    }
  } else {
    drawSprite(ctx, recipe.sprite, W / 2 - 280, 370, 560);
  }

  // title
  ctx.fillStyle = '#3b2a2a';
  ctx.font = '700 84px "Pixelify Sans", monospace';
  const lines = wrap(ctx, recipe.title, W - 200).slice(0, 2);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 1180 + i * 92));

  // stats row
  const y0 = 1180 + lines.length * 92 + 20;
  const stats = [
    ['clock', `${recipe.prep + recipe.cook} min`],
    ['coin', `Rs ${costPerServing(recipe)}`],
    ['flame', `${effortIndex(recipe).score}/5 effort`],
  ];
  const bw = 290;
  stats.forEach(([sp, txt], i) => {
    const x = 90 + i * (bw + 15);
    pixelBox(ctx, x, y0, bw, 150, '#fff8ec', 8);
    drawSprite(ctx, sp, x + 24, y0 + 35, 80);
    ctx.font = '800 40px Nunito, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3b2a2a';
    ctx.fillText(txt, x + 112, y0 + 92);
  });

  // footer
  ctx.textAlign = 'center';
  ctx.font = '600 48px "Pixelify Sans", monospace';
  ctx.fillStyle = '#6b5552';
  ctx.fillText(`by @${author.handle}`, W / 2, y0 + 250);
  pixelBox(ctx, 200, H - 230, W - 400, 140, '#ffd35c', 10);
  drawSprite(ctx, 'ricecooker', 230, H - 215, 110);
  ctx.fillStyle = '#3b2a2a';
  ctx.font = '700 64px "Pixelify Sans", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('GIKitchen', 360, H - 140);
}

export default function ShareCard({ recipe, onClose }) {
  const ref = useRef(null);
  const [mode, setMode] = useState('try');
  const [photo, setPhoto] = useState(null);
  const author = USERS[recipe.author] || USERS.me;

  useEffect(() => { if (ref.current) render(ref.current, { recipe, mode, photo, author }); }, [recipe, mode, photo, author]);

  const getBlob = () => new Promise((res) => ref.current.toBlob(res, 'image/png'));
  const download = async () => {
    const blob = await getBlob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gikitchen-${recipe.id}.png`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const share = async () => {
    const blob = await getBlob();
    const file = new File([blob], `gikitchen-${recipe.id}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: recipe.title, text: `${recipe.title} on GIKitchen` }); } catch { /* cancelled */ }
    } else download();
  };

  return (
    <Modal onClose={onClose} label="Share recipe card">
      <h2><Sprite name="camera" size={28} /> Share to your story</h2>
      <p className="muted small">A cute 9:16 card for Instagram / WhatsApp stories.</p>
      <div className="chips" style={{ marginBottom: 14 }}>
        <button className={`chip ${mode === 'try' ? 'on' : ''}`} onClick={() => setMode('try')}>Try this recipe</button>
        <button className={`chip ${mode === 'made' ? 'on' : ''}`} onClick={() => setMode('made')}>I made this!</button>
        <label className="upload">
          <Sprite name="camera" size={18} /> {photo ? 'Change photo' : 'Use my photo'}
          <input type="file" accept="image/*" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { const r = new FileReader(); r.onload = () => setPhoto(r.result); r.readAsDataURL(f); }
          }} />
        </label>
        {photo && <button className="chip" onClick={() => setPhoto(null)}>Remove photo</button>}
      </div>
      <div className="share-preview"><canvas ref={ref} width={W} height={H} /></div>
      <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
        <button className="btn red" onClick={share}><Sprite name="sparkle" size={20} /> Share</button>
        <button className="btn white" onClick={download}>Download PNG</button>
      </div>
    </Modal>
  );
}
