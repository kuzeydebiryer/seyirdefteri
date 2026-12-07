import { initializeApp } from 'firebase/app'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'
import { getFunctions } from 'firebase/functions'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const app = initializeApp(firebaseConfig)
// 🌐 Zayıf/kısıtlı bağlantılar için:
//  • experimentalAutoDetectLongPolling: bazı mobil operatörler ve kurum ağları Firestore'un akış
//    bağlantısını (WebChannel) kesiyor; SDK bunu fark edip uzun yoklamaya (long polling) geçer.
//  • persistentLocalCache: okunan belgeler cihazda (IndexedDB) saklanır; bağlantı koptuğunda ya da
//    çok yavaşladığında daha önce açılan içerikler önbellekten gösterilir. Birden çok sekmeyle uyumlu.
//    (Tarayıcı IndexedDB'ye izin vermezse SDK kendiliğinden bellek önbelleğine düşer.)
function firestoreBaslat() {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  } catch (e) {
    console.warn('Firestore önbelleği açılamadı, varsayılan ayarla devam:', e?.message)
    return getFirestore(app)
  }
}
export const db = firestoreBaslat()
export const auth = getAuth(app)
// Fonksiyonların europe-west1'de deploy edildiği bölgeyle eşleşmesi gerekiyor
// (bkz. functions/index.js setGlobalOptions) — yoksa çağrı varsayılan
// us-central1'e gider ve 404/CORS hatası alırsınız.
export const functions = getFunctions(app, 'europe-west1')
export const storage = getStorage(app)