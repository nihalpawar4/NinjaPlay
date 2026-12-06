import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

const env = import.meta.env ?? {};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyBWoSZ2svP9xU1CuTn2NHKCKr-SlV69UYA',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'ninjaplay.firebaseapp.com',
  databaseURL: env.VITE_FIREBASE_DATABASE_URL || 'https://ninjaplay-default-rtdb.firebaseio.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'ninjaplay',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'ninjaplay.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '998616031031',
  appId: env.VITE_FIREBASE_APP_ID || '1:998616031031:web:6e101e7f6f7f29f0ab44b2',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const rtdb = getDatabase(app);
