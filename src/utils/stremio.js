import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'

// 📺 Stremio / Nuvio katalog eklentisi — kişisel adres anahtarı.
// stremioAnahtarlari/{anahtar} → { kullaniciId, olusturma, raflar? } (raflar yoksa hepsi görünür). Anahtar tahmin edilemez (32 karakter);
// adresi bilen herkes katalogu görebilir, bu yüzden "Adresi yenile" eskisini iptal eder.

export const STREMIO_KOK = 'https://seyirdefteri.net/stremio'

function rastgeleAnahtar(uzunluk = 32) {
  const harfler = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const dizi = new Uint32Array(uzunluk)
  crypto.getRandomValues(dizi)
  return Array.from(dizi, (x) => harfler[x % harfler.length]).join('')
}

// Seçilebilir raf grupları (fonksiyondaki raf kimlikleriyle eşleşir).
export const RAF_GRUPLARI = [
  { key: 'dijital', ad: '🆕 Dijitalde Yeni Çıkanlar', aciklama: 'Sitedeki bölümle aynı, en yeni başta' },
  { key: 'platform', ad: '📡 Platformlarda Yeni', aciklama: 'Son 30 günde her platforma eklenenler (platform başına bir raf)' },
  { key: 'izlenecek', ad: '📌 İzleyeceklerim', aciklama: 'Film ve dizi ayrı raflarda' },
  { key: 'liste', ad: '📋 Listelerim', aciklama: 'Her listen ayrı bir raf' },
  { key: 'dis', ad: '🏅 Dış listeler', aciklama: 'Letterboxd 500, IMDb 250 vb.' },
  { key: 'oscar', ad: '🏆 Oscar adayları', aciklama: 'Oscar bölümündeki son sezonun filmleri' },
]
export const VARSAYILAN_RAFLAR = RAF_GRUPLARI.map((g) => g.key)

// → { anahtar, raflar } | null
export async function stremioAnahtarimiGetir(uid) {
  const s = await getDocs(query(collection(db, 'stremioAnahtarlari'), where('kullaniciId', '==', uid)))
  const d = s.docs[0]
  return d ? { anahtar: d.id, raflar: Array.isArray(d.data().raflar) ? d.data().raflar : VARSAYILAN_RAFLAR } : null
}

// Yeni adres (eskisi iptal edilir); raf seçimi korunur.
export async function stremioAnahtariOlustur(uid, raflar = VARSAYILAN_RAFLAR) {
  const eskiler = await getDocs(query(collection(db, 'stremioAnahtarlari'), where('kullaniciId', '==', uid)))
  await Promise.all(eskiler.docs.map((d) => deleteDoc(d.ref)))
  const anahtar = rastgeleAnahtar()
  await setDoc(doc(db, 'stremioAnahtarlari', anahtar), { kullaniciId: uid, olusturma: serverTimestamp(), raflar })
  return anahtar
}

export const stremioRaflariniKaydet = (anahtar, raflar) =>
  updateDoc(doc(db, 'stremioAnahtarlari', anahtar), { raflar: raflar.filter((r) => VARSAYILAN_RAFLAR.includes(r)) })

export async function stremioAnahtariniIptalEt(uid) {
  const eskiler = await getDocs(query(collection(db, 'stremioAnahtarlari'), where('kullaniciId', '==', uid)))
  await Promise.all(eskiler.docs.map((d) => deleteDoc(d.ref)))
}

export const manifestAdresi = (anahtar) => `${STREMIO_KOK}/${anahtar}/manifest.json`
// Stremio uygulamasını doğrudan "eklenti yükle" ekranında açar.
export const stremioUygulamaAdresi = (anahtar) => manifestAdresi(anahtar).replace(/^https:\/\//, 'stremio://')
