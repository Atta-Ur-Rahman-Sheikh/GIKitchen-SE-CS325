import { useEffect, useRef, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { getSprite } from '../pixel/sprites.js';
import { Modal } from './ui.jsx';
import { costPerServing, effortIndex } from '../lib/recipeMath.js';
import { useStore } from '../state/store.jsx';
import { handleImageInput } from '../lib/images.js';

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

function pixelBox(ctx, x, y, w, h, fill, b = 12, ink = '#3b2a2a') {
  ctx.fillStyle = ink;
  ctx.fillRect(x + b, y, w - 2 * b, h);
  ctx.fillRect(x, y + b, w, h - 2 * b);
  ctx.fillStyle = fill;
  ctx.fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
}

function wrap(ctx, text, maxW) {
  const words = String(text || '').split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

// Card themes: background, pattern, text colours and accent pieces.
export const THEMES = [
  { id: 'butter', name: 'Butter', bg: '#fff3dc', pattern: 'dots', patternColour: '#f3dcb5', text: '#3b2a2a', sub: '#6b5552', badge: '#ffd35c', stat: '#fff8ec', statText: '#3b2a2a', sparkle: 'sparkle' },
  { id: 'tomato', name: 'Tomato', bg: '#e8574d', pattern: 'checker', patternColour: '#de4d43', text: '#fff8ec', sub: '#ffe0d6', badge: '#ffd35c', stat: '#fff8ec', statText: '#3b2a2a', frame: '#fff1d6', sparkle: 'heart' },
  { id: 'matcha', name: 'Matcha', bg: '#d8f0d0', pattern: 'stripes', patternColour: '#c8e6be', text: '#2f4a2c', sub: '#4a6b45', badge: '#f4a3a8', stat: '#fff8ec', statText: '#2f4a2c', sparkle: 'leaf' },
  { id: 'sakura', name: 'Sakura', bg: '#ffe3ea', pattern: 'hearts', patternColour: '#f9c7d3', text: '#5a2f3a', sub: '#8a5a66', badge: '#f4a3a8', stat: '#fff8ec', statText: '#5a2f3a', sparkle: 'heart' },
  { id: 'night', name: 'Midnight', bg: '#2b2a4a', pattern: 'stars', patternColour: '#4a4878', text: '#fff8ec', sub: '#cfc6e8', badge: '#ffd35c', stat: '#3c3a63', statText: '#fff8ec', frame: '#3c3a63', sparkle: 'star' },
  { id: 'sky', name: 'Sky', bg: '#cfe8f5', pattern: 'grid', patternColour: '#b9dcef', text: '#23435a', sub: '#46708c', badge: '#fff8ec', stat: '#fff8ec', statText: '#23435a', sparkle: 'sparkle' },
];

function drawPattern(ctx, t) {
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = t.patternColour;
  if (t.pattern === 'dots') {
    for (let y = 20; y < H; y += 48) for (let x = 20; x < W; x += 48) ctx.fillRect(x, y, 8, 8);
  } else if (t.pattern === 'checker') {
    for (let y = 0; y < H; y += 60) for (let x = (y / 60) % 2 ? 60 : 0; x < W; x += 120) ctx.fillRect(x, y, 60, 60);
  } else if (t.pattern === 'stripes') {
    for (let x = 0; x < W; x += 72) ctx.fillRect(x, 0, 32, H);
  } else if (t.pattern === 'grid') {
    for (let x = 0; x < W; x += 90) ctx.fillRect(x, 0, 6, H);
    for (let y = 0; y < H; y += 90) ctx.fillRect(0, y, W, 6);
  } else if (t.pattern === 'hearts' || t.pattern === 'stars') {
    const name = t.pattern === 'hearts' ? 'heart' : 'sparkle';
    for (let y = 30, row = 0; y < H; y += 150, row++) {
      for (let x = row % 2 ? 100 : 25; x < W; x += 150) {
        ctx.globalAlpha = t.pattern === 'stars' ? 0.35 : 0.3;
        drawSprite(ctx, name, x, y, 48);
        ctx.globalAlpha = 1;
      }
    }
  }
}

function loadImg(src) {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

async function render(canvas, { recipe, mode, photo, author, theme }) {
  await document.fonts?.load('700 80px "Kitchen Pixel"', 'GIKitchen 0123456789').catch(() => {});
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  const t = theme;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  drawPattern(ctx, t);

  // header
  ctx.fillStyle = t.text;
  ctx.font = '700 64px "Kitchen Pixel", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(mode === 'made' ? 'I MADE THIS!' : 'TRY THIS RECIPE', W / 2, 170);
  drawSprite(ctx, t.sparkle, 110, 100, 96);
  drawSprite(ctx, t.sparkle, W - 206, 100, 96);

  // main art frame
  pixelBox(ctx, 90, 240, W - 180, 820, t.frame || recipe.colour || '#ffe9c2', 14);
  let drewPhoto = false;
  if (photo) {
    const img = await loadImg(photo);
    if (img && img.width && img.height) {
      const fw = W - 180 - 56; const fh = 820 - 56;
      const sc = Math.max(fw / img.width, fh / img.height);
      const sw = fw / sc; const sh = fh / sc;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 118, 268, fw, fh);
      ctx.imageSmoothingEnabled = false;
      drewPhoto = true;
    }
  }
  if (!drewPhoto) drawSprite(ctx, recipe.sprite, W / 2 - 280, 370, 560);

  // title (shrinks to fit two lines)
  ctx.fillStyle = t.text;
  let size = 84;
  let lines;
  do {
    ctx.font = `700 ${size}px "Kitchen Pixel", monospace`;
    lines = wrap(ctx, recipe.title, W - 200);
    size -= 6;
  } while (lines.length > 2 && size > 52);
  lines = lines.slice(0, 2);
  const lh = size + 14;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 1180 + i * lh));

  // stats row
  const y0 = 1180 + lines.length * lh + 20;
  const effort = effortIndex(recipe);
  const stats = [
    ['clock', `${recipe.prep + recipe.cook} min`],
    ['coin', `Rs ${costPerServing(recipe)}`],
    ['flame', effort.label],
  ];
  const bw = 290;
  stats.forEach(([sp, txt], i) => {
    const x = 90 + i * (bw + 15);
    pixelBox(ctx, x, y0, bw, 150, t.stat, 8);
    drawSprite(ctx, sp, x + 22, y0 + 35, 80);
    ctx.textAlign = 'left';
    ctx.fillStyle = t.statText;
    let fs = 40;
    ctx.font = `700 ${fs}px "Kitchen Pixel", monospace`;
    while (ctx.measureText(txt).width > bw - 124 && fs > 26) { fs -= 2; ctx.font = `700 ${fs}px "Kitchen Pixel", monospace`; }
    ctx.fillText(txt, x + 110, y0 + 90);
  });

  // footer
  ctx.textAlign = 'center';
  ctx.font = '600 48px "Kitchen Pixel", monospace';
  ctx.fillStyle = t.sub;
  ctx.fillText(`by ${author.name}`, W / 2, y0 + 250, W - 180);
  pixelBox(ctx, 200, H - 230, W - 400, 140, t.badge, 10);
  drawSprite(ctx, 'logo', 230, H - 215, 110);
  ctx.fillStyle = '#3b2a2a';
  ctx.font = '700 64px "Kitchen Pixel", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('GIKitchen', 360, H - 140);
}

export default function ShareCard({ recipe, onClose }) {
  const ref = useRef(null);
  const { notify, userOf } = useStore();
  const [mode, setMode] = useState('try');
  const [themeId, setThemeId] = useState('butter');
  const [photo, setPhoto] = useState(recipe.cover || null);
  const [status, setStatus] = useState('drawing'); // drawing | ready | error
  const [busy, setBusy] = useState(false);
  const url = new URL(window.location.pathname, window.location.origin);
  url.hash = '/recipe/' + encodeURIComponent(recipe.id);
  const link = recipe.status === 'approved' ? url.href : '';
  const linkField = useRef(null);
  const [copyMessage, setCopyMessage] = useState('');
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyMessage('Link copied!');
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      setCopyMessage('Select and copy the link above.');
    }
  }
  const author = userOf(recipe.author);
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];

  useEffect(() => {
    let cancelled = false;
    if (!ref.current) return undefined;
    setStatus('drawing');
    render(ref.current, { recipe, mode, photo, author, theme })
      .then(() => !cancelled && setStatus('ready'))
      .catch((err) => { console.error(err); if (!cancelled) setStatus('error'); });
    return () => { cancelled = true; };
  }, [recipe, mode, photo, author, theme]);

  const getBlob = () => new Promise((resolve, reject) => {
    try {
      ref.current.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/png');
    } catch (e) { reject(e); }
  });

  const fileName = `gikitchen-${recipe.id}-${theme.id}.png`;
  const download = async () => {
    setBusy(true);
    try {
      const blob = await getBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Card saved', 'sparkle');
    } catch {
      notify("Couldn't create the image. Please try again.", 'warning', 'error');
    } finally { setBusy(false); }
  };

  const share = async () => {
    setBusy(true);
    try {
      const blob = await getBlob();
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: recipe.title, text: `${recipe.title} on GIKitchen`, ...(link && { url: link }) });
      } else {
        setBusy(false);
        await download();
        return;
      }
    } catch (err) {
      if (err?.name !== 'AbortError') notify("Sharing didn't work here, so try Download instead.", 'warning', 'error');
    } finally { setBusy(false); }
  };

  const disabled = busy || status !== 'ready';

  return (
    <Modal onClose={onClose} label="Share recipe card">
      <h2>Share recipe</h2>
      {link && <div className="recipe-link">
        <input ref={linkField} type="text" aria-label="Recipe link" readOnly value={link} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn sm" onClick={copyLink}>Copy link</button>
        {copyMessage && <span role="status" className="small">{copyMessage}</span>}
      </div>}

      <div className="share-layout">
        <div className="share-options">
          <div className="share-preview">
            <canvas ref={ref} width={W} height={H} aria-label={`Preview of the ${theme.name} share card`} />
            {status === 'drawing' && <span className="share-status">Drawing…</span>}
            {status === 'error' && <span className="share-status error">Couldn't draw the card.</span>}
          </div>

          <div className="share-controls">
            <p className="px small">Style</p>
            <div className="theme-grid" role="radiogroup" aria-label="Card style">
              {THEMES.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={themeId === t.id}
                  className={`theme-swatch ${themeId === t.id ? 'on' : ''}`} onClick={() => setThemeId(t.id)}>
                  <span className="swatch" style={{ background: t.bg }}><i style={{ background: t.badge }} /></span>
                  {t.name}
                </button>
              ))}
            </div>

            <p className="px small">Text</p>
            <div className="chips">
              <button type="button" className={`chip ${mode === 'try' ? 'on' : ''}`} aria-pressed={mode === 'try'} onClick={() => setMode('try')}>Try this recipe</button>
              <button type="button" className={`chip ${mode === 'made' ? 'on' : ''}`} aria-pressed={mode === 'made'} onClick={() => setMode('made')}>I made this!</button>
            </div>

            <p className="px small">Photo</p>
            <div className="chips">
              <label className="upload">
                <Sprite name="camera" size={18} /> {photo ? 'Change photo' : 'Use my photo'}
                <input type="file" accept="image/*" onChange={(e) => handleImageInput(e, setPhoto, (msg) => notify(msg, 'camera', 'error'))} />
              </label>
              {photo && <button type="button" className="chip" onClick={() => setPhoto(null)}>Remove</button>}
            </div>
          </div>
        </div>
        <div className="row share-actions">
          <button type="button" className="btn red" onClick={share} disabled={disabled}>Share</button>
          <button type="button" className="btn white" onClick={download} disabled={disabled}>Download</button>
        </div>
      </div>
    </Modal>
  );
}
