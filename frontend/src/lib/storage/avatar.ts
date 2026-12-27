import { DraftError } from "@/lib/storage/draft-error";
/** Make an orientation-correct, bounded photo that can travel with an offline draft. */
export async function prepareDraftAvatar(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > 5 * 1024 * 1024
  )
    throw new DraftError("请选择 5 MB 以内的 JPEG、PNG 或 WebP 图片。");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return draftPhoto(canvas);
  } catch {
    throw new DraftError("无法读取这张图片，请重新选择 JPEG、PNG 或 WebP 文件。");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function draftPhoto(canvas: HTMLCanvasElement) {
  const photo = canvas.toDataURL("image/jpeg", 0.78);
  if (photo.length > 131072 || !photo.startsWith("data:image/jpeg;base64,")) throw new Error();
  return photo;
}
