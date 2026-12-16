/** Browser only: checks a photo on the device and gets a file ready for the AI. */
import { MAX_READ_BYTES, photoProblems, type Problem } from './file-reading';

export interface ReadyFile { problems: Problem[]; /** Null when the file can't be prepared or is too big. */ base64: string | null; mimeType: 'image/jpeg' | 'application/pdf'; tooBig: boolean }

const toBase64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result).split(',')[1] ?? ''); r.onerror = () => fail(r.error ?? new Error('read'));
  r.readAsDataURL(blob);
});

function draw(img: CanvasImageSource, w: number, h: number, longest: number) {
  const s = Math.min(1, longest / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(3, Math.round(w * s)); canvas.height = Math.max(3, Math.round(h * s));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export async function prepareFile(file: File): Promise<ReadyFile> {
  if (file.type === 'application/pdf') {
    const tooBig = file.size > MAX_READ_BYTES;
    return { problems: [], base64: tooBig ? null : await toBase64(file), mimeType: 'application/pdf', tooBig };
  }
  const img = await createImageBitmap(file);
  try {
    const { canvas, ctx } = draw(img, img.width, img.height, 1000);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const gray = new Uint8Array(data.length / 4);
    for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4]! * 299 + data[i * 4 + 1]! * 587 + data[i * 4 + 2]! * 114) / 1000;
    const problems = photoProblems(gray, canvas.width, canvas.height, img);
    if (problems.length) return { problems, base64: null, mimeType: 'image/jpeg', tooBig: false };
    // A fresh, smaller copy for the AI: it leaves out the location and device details a phone saves in a photo.
    const copy = draw(img, img.width, img.height, 2000).canvas;
    const blob = await new Promise<Blob | null>((done) => copy.toBlob(done, 'image/jpeg', 0.88));
    return { problems: [], base64: blob ? await toBase64(blob) : null, mimeType: 'image/jpeg', tooBig: false };
  } finally { img.close(); }
}
