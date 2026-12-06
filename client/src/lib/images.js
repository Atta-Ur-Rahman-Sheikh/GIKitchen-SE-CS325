// Safe image upload helper: checks the file, then shrinks it to a small JPEG before upload.
// Phone photos can be 10-20 MB and 4000px+, so we decode with createImageBitmap where available
// (much lighter on memory than a data URL) and fall back to an <img> for older browsers.

const MAX_BYTES = 30 * 1024 * 1024; // original file
const MAX_SIDE = 1000; // px, longest edge after resizing
const EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i;

export class ImageError extends Error {}

const isHeic = (file) => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close?.() };
    } catch { /* fall through to <img> */ }
  }
  return loadImage(file);
}

/** Returns a compressed JPEG data URL, or throws ImageError with a friendly message. */
export async function prepareImage(file) {
  if (!file) throw new ImageError('No file selected.');
  // Some Android galleries hand over files with an empty type, so also accept a known extension.
  if (!file.type?.startsWith('image/') && !EXT.test(file.name || '')) throw new ImageError('Please choose a photo (JPG or PNG).');
  if (file.size > MAX_BYTES) throw new ImageError('That photo is over 30 MB. Try a smaller one.');

  let img;
  try {
    img = await decode(file);
  } catch {
    throw new ImageError(isHeic(file)
      ? "This phone saved the photo as HEIC, which this browser can't open. Take a screenshot of it, or set the camera to 'Most compatible', then try again."
      : "That photo couldn't be opened. Try a JPG or PNG.");
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageError("Your browser couldn't resize that photo. Try another one.");
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img.source, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', 0.82);
    canvas.width = canvas.height = 0; // free the memory now (helps low-end phones)
    if (!out.startsWith('data:image/jpeg')) throw new ImageError("Your browser couldn't resize that photo. Try another one.");
    return out;
  } finally {
    img.done();
  }
}

/** Wire a file input to prepareImage, reporting problems through `onError`. */
export async function handleImageInput(event, onDone, onError) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  try {
    onDone(await prepareImage(file));
  } catch (err) {
    onError(err instanceof ImageError ? err.message : 'Something went wrong with that photo.');
  } finally {
    input.value = ''; // allow choosing the same file again
  }
}
