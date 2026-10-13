import { Storage, Bucket } from '@google-cloud/storage';
import { config } from './env';

export const storage = new Storage({
  ...(config.gcs.projectId ? { projectId: config.gcs.projectId } : {}),
  ...(config.gcs.keyFilename ? { keyFilename: config.gcs.keyFilename } : {})
});

export const bucket: Bucket = storage.bucket(config.gcs.bucketName || '');
