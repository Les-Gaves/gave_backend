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

export async function generateV4ReadSignedUrl(
  filename: string,
  expiresInMinutes = 15
): Promise<string> {
  const file = bucket.file(filename);

  const [url] = await file.getSignedUrl({
    version: 'v4',
    action: 'read',
    expires: Date.now() + expiresInMinutes * 60 * 1000
  });

  return url;
}
