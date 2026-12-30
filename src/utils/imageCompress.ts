/**
 * Validates and compresses prize images on the client so SQLite and live TV
 * WebSocket payloads remain lightweight and fast.
 */

export const MAX_PRIZE_IMAGE_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB raw file limit
const MAX_DIMENSION = 480; // px
const JPEG_QUALITY = 0.82;

export async function compressPrizeImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen (JPG, PNG o WebP).');
  }

  if (file.size > MAX_PRIZE_IMAGE_UPLOAD_BYTES) {
    throw new Error('La imagen supera el límite máximo de 2 MB. Elige una imagen más liviana.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('La imagen no es válida o está dañada.'));
    image.src = rawDataUrl;
  });

  let { width, height } = img;
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    if (width >= height) {
      height = Math.round((height * MAX_DIMENSION) / width);
      width = MAX_DIMENSION;
    } else {
      width = Math.round((width * MAX_DIMENSION) / height);
      height = MAX_DIMENSION;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  // Fill soft white background for transparent PNGs converted to JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Use JPEG for maximum compatibility with Samsung Smart TVs and jsPDF
  const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  return compressed;
}
