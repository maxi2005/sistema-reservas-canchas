import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  getDocs,
  writeBatch,
  query,
  limit,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyA20W_Qt5Jrkkq_nChEVOjnMtkgtzJwqpY',
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'sportbook-app-5eec0.firebaseapp.com',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'sportbook-app-5eec0',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'sportbook-app-5eec0.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '716019219364',
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:716019219364:web:5341e1b574194fc7679f31',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-PPBWET9TT1',
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function clearCollection(collectionName, batchSize = 200) {
  let deleted = 0;
  while (true) {
    const snap = await getDocs(query(collection(db, collectionName), limit(batchSize)));
    if (snap.empty) break;

    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
    deleted += snap.size;
    console.log(`[${collectionName}] borrados: ${deleted}`);
  }
  return deleted;
}

async function main() {
  console.log('Iniciando limpieza: colección bookings (usuarios se conservan)...');
  const deletedBookings = await clearCollection('bookings');
  console.log(`✅ Limpieza completa. bookings eliminadas: ${deletedBookings}`);
}

main().catch((err) => {
  console.error('❌ Error limpiando Firestore:', err);
  process.exit(1);
});
