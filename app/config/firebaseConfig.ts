/**
 * Configuración de Firebase.
 * Opcional: define variables en `.env` en la raíz (ver `.env.example`).
 * Expo inyecta solo las que empiezan por EXPO_PUBLIC_ al compilar.
 */
export type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

const FALLBACK: FirebaseClientConfig = {
  apiKey: 'AIzaSyA20W_Qt5Jrkkq_nChEVOjnMtkgtzJwqpY',
  authDomain: 'sportbook-app-5eec0.firebaseapp.com',
  projectId: 'sportbook-app-5eec0',
  storageBucket: 'sportbook-app-5eec0.firebasestorage.app',
  messagingSenderId: '716019219364',
  appId: '1:716019219364:web:5341e1b574194fc7679f31',
  measurementId: 'G-PPBWET9TT1',
};

function pick(env: string | undefined, fallback: string): string {
  const v = env?.trim();
  return v && v.length > 0 ? v : fallback;
}

export function getFirebaseConfig(): FirebaseClientConfig {
  return {
    apiKey: pick(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, FALLBACK.apiKey),
    authDomain: pick(process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN, FALLBACK.authDomain),
    projectId: pick(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, FALLBACK.projectId),
    storageBucket: pick(process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET, FALLBACK.storageBucket),
    messagingSenderId: pick(
      process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      FALLBACK.messagingSenderId
    ),
    appId: pick(process.env.EXPO_PUBLIC_FIREBASE_APP_ID, FALLBACK.appId),
    measurementId: pick(
      process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
      FALLBACK.measurementId ?? 'G-PPBWET9TT1'
    ),
  };
}
