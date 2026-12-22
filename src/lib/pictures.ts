const MAX = 5 * 1024 * 1024;

/**
 * Makes a phone photo small enough to send. Drawing it again also drops the place and time that phones
 * hide inside a JPG. Returns null when it is not a picture that can be used.
 */
export async function preparePicture(file: File): Promise<Blob | null> {
  if (file.type === 'image/png' && file.size < 1.5 * 1024 * 1024) return file;
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.87));
      return out && out.size <= MAX ? out : null;
    } finally { URL.revokeObjectURL(url); }
  } catch { return null; }
}
