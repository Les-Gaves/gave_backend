import { Readable } from 'stream';
import { bucket } from '../config/storage';

export async function uploadFileStream(
  fileBuffer: Buffer,
  destinationPath: string,
  mimeType: string
): Promise<string> {
  const file = bucket.file(destinationPath);

  await new Promise<void>((resolve, reject) => {
    const stream = file.createWriteStream({
      metadata: {
        contentType: mimeType
      },
      resumable: false
    });

    stream.on('error', reject);
    stream.on('finish', resolve);
    stream.end(fileBuffer);
  });

  return file.name;
}

export function downloadFileStream(filePath: string): Readable {
  const file = bucket.file(filePath);
  return file.createReadStream();
}

export async function deleteFile(filePath: string): Promise<void> {
  const file = bucket.file(filePath);
  await file.delete();
}

export async function generateV4UploadSignedUrl(
  filename: string,
  mimeType: string,
  expiresInMinutes = 15
): Promise<string> {
  const file = bucket.file(filename);

  const [url] = await file.getSignedUrl({
    version: 'v4',
    action: 'write',
    expires: Date.now() + expiresInMinutes * 60 * 1000,
    contentType: mimeType
  });

  return url;
}

const readUrlCache = new Map<string, { url: string; expiresAt: number }>();
const MAX_CACHE_ENTRIES = 500;

export async function generateV4ReadSignedUrl(
  filename: string,
  expiresInMinutes = 15
): Promise<string> {
  const now = Date.now();
  const cached = readUrlCache.get(filename);
  if (cached && cached.expiresAt > now) {
    return cached.url;
  }

  const file = bucket.file(filename);
  const ttlMs = expiresInMinutes * 60 * 1000;

  const [url] = await file.getSignedUrl({
    version: 'v4',
    action: 'read',
    expires: now + ttlMs
  });

  // Cache avec marge de sécurité avant expiration de l'URL signée
  const cacheTtlMs = Math.max(0, ttlMs - 5 * 60 * 1000);
  if (cacheTtlMs > 0) {
    if (readUrlCache.size >= MAX_CACHE_ENTRIES) readUrlCache.clear();
    readUrlCache.set(filename, { url, expiresAt: now + cacheTtlMs });
  }

  return url;
}
