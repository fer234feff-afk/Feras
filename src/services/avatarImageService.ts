import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { decompressFrames, parseGIF } from 'gifuct-js';

export const MAX_AVATAR_DATA_URL_LENGTH = 340000;
const MAX_INPUT_FILE_BYTES = 12 * 1024 * 1024;

export function isGifFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime === 'image/gif') return true;
  return /\.gif$/i.test(file.name || '');
}

export function isGifImageUrl(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (/^data:image\/gif/i.test(clean)) return true;
  return /\.gif(\?|#|$)/i.test(clean);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

async function compressStaticImageFile(
  file: File,
  options: { cropSquare: boolean; maxDim: number; maxDataUrlLength: number }
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('objectUrl failed'));
      el.src = objectUrl;
    });
  } catch {
    URL.revokeObjectURL(objectUrl);
    const dataUrl = await readFileAsDataUrl(file);
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('صيغة الصورة غير مدعومة.'));
      el.src = dataUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const staticLimit = Math.min(75000, options.maxDataUrlLength);

  if (options.cropSquare) {
    const minSide = Math.min(naturalW, naturalH);
    const sx = (naturalW - minSide) / 2;
    const sy = (naturalH - minSide) / 2;
    const topDim = Math.min(options.maxDim, 320);

    const attempts: Array<{ size: number; quality: number }> = [
      { size: topDim, quality: 0.84 },
      { size: Math.min(topDim, 256), quality: 0.72 },
      { size: Math.min(topDim, 256), quality: 0.56 },
      { size: 192, quality: 0.68 },
      { size: 192, quality: 0.5 },
      { size: 144, quality: 0.55 },
    ];

    const canvas = document.createElement('canvas');
    for (const { size, quality } of attempts) {
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر معالجة الصورة.');
      ctx.fillStyle = '#18181F';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const out = canvas.toDataURL('image/jpeg', quality);
      if (out.length <= staticLimit) {
        return out;
      }
    }
  } else {
    const baseRatio = Math.min(1, options.maxDim / Math.max(naturalW, naturalH));
    const scaleFactors = [1, 0.78, 0.6];
    const qualities = [0.82, 0.66, 0.5];
    const canvas = document.createElement('canvas');

    for (const scale of scaleFactors) {
      const w = Math.max(1, Math.round(naturalW * baseRatio * scale));
      const h = Math.max(1, Math.round(naturalH * baseRatio * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر معالجة الصورة.');
      ctx.fillStyle = '#18181F';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      for (const quality of qualities) {
        const out = canvas.toDataURL('image/jpeg', quality);
        if (out.length <= staticLimit) {
          return out;
        }
      }
    }
  }

  throw new Error('تعذر ضغط الصورة بما يكفي، جرّب صورة أخرى.');
}

async function optimizeAnimatedGifFile(
  file: File,
  options: { cropSquare: boolean; maxDataUrlLength: number }
): Promise<{ dataUrl: string; isGif: boolean }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  if (rawDataUrl.startsWith('data:image/gif') && rawDataUrl.length <= options.maxDataUrlLength) {
    return { dataUrl: rawDataUrl, isGif: true };
  }

  const buffer = await file.arrayBuffer();
  const parsed = parseGIF(buffer);
  const frames = decompressFrames(parsed, true);

  if (frames.length === 0) {
    throw new Error('تعذر قراءة إطارات ملف الـ GIF.');
  }

  // Single-frame GIFs can safely fall back to compact JPEG if larger than limit
  if (frames.length === 1) {
    const out = await compressStaticImageFile(file, {
      cropSquare: options.cropSquare,
      maxDim: options.cropSquare ? 256 : 720,
      maxDataUrlLength: options.maxDataUrlLength,
    });
    return { dataUrl: out, isGif: false };
  }

  const gifW = Math.max(1, parsed.lsd.width || frames[0].dims.width);
  const gifH = Math.max(1, parsed.lsd.height || frames[0].dims.height);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = gifW;
  srcCanvas.height = gifH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('تعذر معالجة ملف الـ GIF.');

  const patchCanvas = document.createElement('canvas');
  const patchCtx = patchCanvas.getContext('2d');
  if (!patchCtx) throw new Error('تعذر معالجة ملف الـ GIF.');

  const baseMaxDim = options.cropSquare ? 160 : 280;
  let sampleW: number;
  let sampleH: number;
  let sx = 0;
  let sy = 0;
  let sw = gifW;
  let sh = gifH;

  if (options.cropSquare) {
    const minSide = Math.min(gifW, gifH);
    sx = (gifW - minSide) / 2;
    sy = (gifH - minSide) / 2;
    sw = minSide;
    sh = minSide;
    const targetSide = Math.min(baseMaxDim, minSide);
    sampleW = Math.max(48, targetSide);
    sampleH = Math.max(48, targetSide);
  } else {
    const ratio = Math.min(1, baseMaxDim / Math.max(gifW, gifH));
    sampleW = Math.max(64, Math.round(gifW * ratio));
    sampleH = Math.max(48, Math.round(gifH * ratio));
  }

  interface SampledFrame {
    canvas: HTMLCanvasElement;
    delayMs: number;
  }

  const sampledFrames: SampledFrame[] = [];
  // Guard extreme frame counts (>180) so mobile CPU stays responsive
  const preThinStep = frames.length > 180 ? Math.ceil(frames.length / 120) : 1;
  let accumulatedDelay = 0;

  for (let idx = 0; idx < frames.length; idx += 1) {
    const frame = frames[idx];
    const { width, height, left, top } = frame.dims;

    let prevSnapshot: ImageData | null = null;
    if (frame.disposalType === 3) {
      prevSnapshot = srcCtx.getImageData(0, 0, gifW, gifH);
    }

    if (width > 0 && height > 0) {
      if (patchCanvas.width !== width || patchCanvas.height !== height) {
        patchCanvas.width = width;
        patchCanvas.height = height;
      }
      const imgData = new ImageData(new Uint8ClampedArray(frame.patch), width, height);
      patchCtx.putImageData(imgData, 0, 0);
      srcCtx.drawImage(patchCanvas, left, top);
    }

    accumulatedDelay += Math.max(20, frame.delay || 80);

    if (idx % preThinStep === 0 || idx === frames.length - 1) {
      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = sampleW;
      frameCanvas.height = sampleH;
      const fCtx = frameCanvas.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = '#18181F';
        fCtx.fillRect(0, 0, sampleW, sampleH);
        fCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sampleW, sampleH);
        sampledFrames.push({
          canvas: frameCanvas,
          delayMs: accumulatedDelay,
        });
      }
      accumulatedDelay = 0;
    }

    if (frame.disposalType === 2 && width > 0 && height > 0) {
      srcCtx.clearRect(left, top, width, height);
    } else if (frame.disposalType === 3 && prevSnapshot) {
      srcCtx.putImageData(prevSnapshot, 0, 0);
    }
  }

  if (sampledFrames.length === 0) {
    throw new Error('تعذر استخراج إطارات ملف الـ GIF.');
  }

  const passes: Array<{ scale: number; maxColors: number; step: number }> = options.cropSquare
    ? [
        { scale: 1, maxColors: 128, step: 1 },
        { scale: 0.85, maxColors: 96, step: 1 },
        { scale: 0.78, maxColors: 96, step: 2 },
        { scale: 0.68, maxColors: 64, step: 2 },
        { scale: 0.6, maxColors: 64, step: 3 },
        { scale: 0.52, maxColors: 48, step: 3 },
        { scale: 0.45, maxColors: 32, step: 4 },
      ]
    : [
        { scale: 1, maxColors: 128, step: 1 },
        { scale: 0.85, maxColors: 96, step: 1 },
        { scale: 0.72, maxColors: 80, step: 2 },
        { scale: 0.6, maxColors: 64, step: 2 },
        { scale: 0.5, maxColors: 48, step: 3 },
      ];

  const outCanvas = document.createElement('canvas');
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) throw new Error('تعذر معالجة ملف الـ GIF.');

  for (const pass of passes) {
    const outW = Math.max(48, Math.round(sampleW * pass.scale));
    const outH = Math.max(48, Math.round(sampleH * pass.scale));
    outCanvas.width = outW;
    outCanvas.height = outH;

    const encoder = GIFEncoder();
    for (let i = 0; i < sampledFrames.length; i += pass.step) {
      let groupDelay = 0;
      for (let j = i; j < Math.min(sampledFrames.length, i + pass.step); j += 1) {
        groupDelay += sampledFrames[j].delayMs;
      }

      outCtx.fillStyle = '#18181F';
      outCtx.fillRect(0, 0, outW, outH);
      outCtx.drawImage(sampledFrames[i].canvas, 0, 0, outW, outH);

      const rgba = outCtx.getImageData(0, 0, outW, outH).data;
      const palette = quantize(rgba, pass.maxColors, { format: 'rgb565' });
      const indexed = applyPalette(rgba, palette, 'rgb565');

      encoder.writeFrame(indexed, outW, outH, {
        palette,
        delay: Math.max(20, groupDelay),
        repeat: 0,
      });
    }

    encoder.finish();
    const bytes = encoder.bytes();
    const dataUrl = `data:image/gif;base64,${uint8ToBase64(bytes)}`;
    if (dataUrl.length <= options.maxDataUrlLength) {
      return { dataUrl, isGif: true };
    }
  }

  throw new Error(
    'حجم ملف الـ GIF كبير جداً بعد التحسين — اختر GIF أقصر أو ألصق رابط GIF مباشر.'
  );
}

export async function processProfileAvatarFile(
  file: File,
  options?: {
    cropSquare?: boolean;
    maxDim?: number;
    maxDataUrlLength?: number;
  }
): Promise<{ dataUrl: string; isGif: boolean }> {
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('حجم الملف كبير جداً (الحد الأقصى 12 ميجابايت).');
  }

  const cropSquare = options?.cropSquare ?? true;
  const maxDim = options?.maxDim ?? (cropSquare ? 256 : 720);
  const maxDataUrlLength = options?.maxDataUrlLength ?? MAX_AVATAR_DATA_URL_LENGTH;

  if (isGifFile(file)) {
    return optimizeAnimatedGifFile(file, { cropSquare, maxDataUrlLength });
  }

  const dataUrl = await compressStaticImageFile(file, {
    cropSquare,
    maxDim,
    maxDataUrlLength,
  });
  return { dataUrl, isGif: false };
}

export async function processChatImageFile(
  file: File
): Promise<{ dataUrl: string; isGif: boolean }> {
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/') && !/\.(png|jpe?g|webp|gif)$/i.test(file.name || '')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG, PNG, WEBP, GIF).');
  }
  return processProfileAvatarFile(file, {
    cropSquare: false,
    maxDim: 960,
    maxDataUrlLength: MAX_AVATAR_DATA_URL_LENGTH,
  });
}

export async function processChatStickerFile(
  file: File
): Promise<{ dataUrl: string; isGif: boolean }> {
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('حجم الملصق كبير جداً (الحد الأقصى 12 ميجابايت).');
  }
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/') && !/\.(png|jpe?g|webp|gif)$/i.test(file.name || '')) {
    throw new Error('يرجى اختيار ملصق بصيغة PNG أو WEBP أو JPG أو GIF.');
  }

  if (isGifFile(file)) {
    return optimizeAnimatedGifFile(file, {
      cropSquare: false,
      maxDataUrlLength: Math.min(240000, MAX_AVATAR_DATA_URL_LENGTH),
    });
  }

  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('objectUrl failed'));
      el.src = objectUrl;
    });
  } catch {
    URL.revokeObjectURL(objectUrl);
    const raw = await readFileAsDataUrl(file);
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('صيغة الملصق غير مدعومة.'));
      el.src = raw;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const maxLength = 200000;
  const dims = [320, 260, 210, 168];
  const qualities = [0.9, 0.78, 0.62, 0.48];
  const canvas = document.createElement('canvas');

  for (const maxDim of dims) {
    const ratio = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const w = Math.max(1, Math.round(naturalW * ratio));
    const h = Math.max(1, Math.round(naturalH * ratio));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر معالجة الملصق.');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Prefer transparent WebP for small crisp stickers, then PNG
    for (const q of qualities) {
      const webpOut = canvas.toDataURL('image/webp', q);
      if (webpOut.startsWith('data:image/webp;base64,') && webpOut.length <= maxLength) {
        return { dataUrl: webpOut, isGif: false };
      }
    }
    const pngOut = canvas.toDataURL('image/png');
    if (pngOut.startsWith('data:image/png;base64,') && pngOut.length <= maxLength) {
      return { dataUrl: pngOut, isGif: false };
    }
  }

  throw new Error('تعذر ضغط الملصق بما يكفي، جرّب صورة أصغر.');
}
