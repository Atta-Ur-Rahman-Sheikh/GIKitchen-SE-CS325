// Safe image upload helper: checks the file, then shrinks it so photos don't
// blow past browser storage limits (localStorage is only ~5 MB).

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB original file
const MAX_SIDE = 900; // px, longest edge after resizing

export class ImageError extends Error {}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ImageError("That image couldn't be opened. Try a JPG or PNG."));
    img.src = src;
  });
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new ImageError("Couldn't read that file."));
    r.readAsDataURL(file);
  });
}

/** Returns a compressed JPEG data URL, or throws ImageError with a friendly message. */
export async function prepareImage(file) {
  if (!file) throw new ImageError('No file selected.');
  if (!file.type?.startsWith('image/')) throw new ImageError('Please choose an image file.');
  if (file.size > MAX_BYTES) throw new ImageError('That image is over 10 MB. Try a smaller one.');

  const src = await readAsDataURL(file);
  const img = await loadImage(src);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Wire a file input to prepareImage, reporting problems through `onError`. */
export async function handleImageInput(event, onDone, onError) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  try {
    onDone(await prepareImage(file));
  } catch (err) {
    onError(err instanceof ImageError ? err.message : 'Something went wrong with that image.');
  } finally {
    input.value = ''; // allow choosing the same file again
  }
}
