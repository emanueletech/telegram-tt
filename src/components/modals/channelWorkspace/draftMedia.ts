import type { ApiChannelDraftMedia } from '../../../api/types';

const MAX_PHOTO_SIDE = 1600;
const PHOTO_QUALITY = 0.86;
// Larger videos stay in this session only, as they would not fit in the preview storage
const MAX_STORED_VIDEO_SIZE = 4 * 1024 * 1024;

export async function readDraftMediaFiles(files: File[]): Promise<ApiChannelDraftMedia[]> {
  const results = await Promise.all(files.map(async (file) => {
    if (file.type.startsWith('image/')) return readPhoto(file);
    if (file.type.startsWith('video/')) return readVideo(file);
    return undefined;
  }));
  return results.filter(Boolean);
}

async function readPhoto(file: File): Promise<ApiChannelDraftMedia | undefined> {
  const bitmap = await createImageBitmap(file).catch(() => undefined);
  if (!bitmap) return undefined;

  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return {
    id: generateId(),
    type: 'photo',
    url: canvas.toDataURL('image/jpeg', PHOTO_QUALITY),
    mimeType: 'image/jpeg',
    width,
    height,
  };
}

async function readVideo(file: File): Promise<ApiChannelDraftMedia | undefined> {
  const url = file.size <= MAX_STORED_VIDEO_SIZE ? await readAsDataUrl(file) : URL.createObjectURL(file);
  const { width, height } = await getVideoSize(url);
  return {
    id: generateId(),
    type: 'video',
    url,
    mimeType: file.type,
    width,
    height,
  };
}

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function getVideoSize(url: string) {
  return new Promise<{ width: number; height: number }>((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => resolve({ width: video.videoWidth || 1280, height: video.videoHeight || 720 });
    video.onerror = () => resolve({ width: 1280, height: 720 });
    video.src = url;
  });
}

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}
