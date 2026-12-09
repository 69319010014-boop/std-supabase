/**
 * Compress an image File into a JPEG Blob ensuring its size does not exceed maxSizeKB (default 800KB).
 */
export async function compressImageToBlob(
  file: File,
  maxSizeKB = 800
): Promise<Blob> {
  const maxBytes = maxSizeKB * 1024;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
      image.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('ไม่สามารถเปิดไฟล์ได้'));
    reader.readAsDataURL(file);
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้าง Canvas context ได้');
  }

  let width = img.width;
  let height = img.height;
  const maxDimension = 1280;

  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  let quality = 0.85;
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );

    if (blob && blob.size <= maxBytes) {
      return blob;
    }

    if (quality > 0.3) {
      quality -= 0.15;
    } else {
      width = Math.round(width * 0.75);
      height = Math.round(height * 0.75);
    }
  }

  if (!blob) {
    throw new Error('ไม่สามารถบีบอัดรูปภาพได้');
  }

  return blob;
}
