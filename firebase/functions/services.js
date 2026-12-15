import {initializeApp,getApps} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getStorage} from 'firebase-admin/storage';
import {getAuth} from 'firebase-admin/auth';
const projectId=process.env.GCLOUD_PROJECT||process.env.GOOGLE_CLOUD_PROJECT;
const app=getApps()[0] || initializeApp(process.env.FIRESTORE_EMULATOR_HOST?
  {projectId,storageBucket:projectId+'.firebasestorage.app'}:undefined);
export const studioProject=app.options.projectId||projectId;
export const db=getFirestore(app);
export const auth=getAuth(app);
export const bucket=()=>getStorage(app).bucket(process.env.STUDIO_BUCKET||undefined);
export const refs={content:db.collection('studioContent'),staff:db.collection('studioStaff'),history:db.collection('studioHistory'),
  media:db.collection('studioMedia'),inquiries:db.collection('studioRequests'),counters:db.collection('studioActivity')};
