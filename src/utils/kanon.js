import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from './sureliOnbellek.js'

// 📜 Kanon Defteri — her üye her yıl kulüp için "benim 10 filmim"i seçer (+ tek cümlelik savunma).
//   kanonlar/{toplulukId}_{yil}_{uid}  → { toplulukId, yil, kullaniciId, ad, filmler: [{tmdbId, baslik, yil, posterUrl, savunma}], guncelleme }
//   kanonNotlari/{kanonBelgeId}_{tmdbId}_{yazarUid} → başkasının kanonundaki filme bırakılan kısa not
// Okuma: kulüp başına tüm yılların kanonları (4 kişi × birkaç yıl = birkaç belge) + o yılın notları, 10 dk önbellek.
export const KANON_BOYU = 10

export const kanonBelgeId = (toplulukId, yil, uid) => `${toplulukId}_${yil}_${uid}`

export function kulupKanonlariniGetir(toplulukId) {
  return onbellekli('kanon', `liste_${toplulukId}`, 10 * DAKIKA, async () => {
    const s = await getDocs(query(collection(db, 'kanonlar'), where('toplulukId', '==', toplulukId)))
    return s.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

export async function kanonKaydet(toplulukId, yil, uid, ad, filmler) {
  onbellegiTemizle('kanon')
  const temiz = filmler.slice(0, KANON_BOYU).map((f) => ({
    tmdbId: Number(f.tmdbId),
    baslik: String(f.baslik || '').slice(0, 200),
    yil: String(f.yil || '').slice(0, 4),
    posterUrl: String(f.posterUrl || '').slice(0, 300),
    savunma: String(f.savunma || '').slice(0, 240),
  }))
  await setDoc(doc(db, 'kanonlar', kanonBelgeId(toplulukId, yil, uid)), {
    toplulukId,
    yil: Number(yil),
    kullaniciId: uid,
    ad: String(ad || 'Üye').slice(0, 60),
    filmler: temiz,
    guncelleme: serverTimestamp(),
  })
}

export function kanonNotlariniGetir(toplulukId, yil) {
  return onbellekli('kanon', `not_${toplulukId}_${yil}`, 10 * DAKIKA, async () => {
    const s = await getDocs(query(collection(db, 'kanonNotlari'), where('toplulukId', '==', toplulukId), where('yil', '==', Number(yil))))
    return s.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

export async function kanonNotuYaz(toplulukId, yil, kanonId, tmdbId, uid, ad, metin) {
  onbellegiTemizle('kanon')
  const id = `${kanonId}_${tmdbId}_${uid}`
  if (!String(metin || '').trim()) return deleteDoc(doc(db, 'kanonNotlari', id))
  await setDoc(doc(db, 'kanonNotlari', id), {
    toplulukId,
    yil: Number(yil),
    kanonId,
    tmdbId: Number(tmdbId),
    yazarId: uid,
    yazarAdi: String(ad || 'Üye').slice(0, 60),
    not: String(metin).trim().slice(0, 280),
    zaman: serverTimestamp(),
  })
}
