import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { config } from './env';

const app = !getApps().length
  ? initializeApp(
      config.firebase.clientEmail && config.firebase.privateKey
        ? {
            credential: cert({
              projectId: config.firebase.projectId,
              clientEmail: config.firebase.clientEmail,
              privateKey: config.firebase.privateKey
            })
          }
        : config.firebase.projectId
          ? {
              projectId: config.firebase.projectId
            }
          : {}
    )
  : getApps()[0];

export const auth = getAuth(app);
export default app;
