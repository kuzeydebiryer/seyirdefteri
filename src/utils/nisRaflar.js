import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from './sureliOnbellek.js'

// 🗂️ Niş Raflar (v356) — Raf Seçkisi'nin sınırsız kardeşi. Topluluk üyesi olan herkes
// istediği zaman, istediği kadar tematik raf kurar (3–10 yapım + notlar).
//   nisRaflar/{otoId} → { secenId, secenAdi, secenAvatar, toplulukId, baslik, giris,
//                         filmler:[{tmdbId, tur, baslik, yil, posterUrl, not}], olusturma, guncelleme }
// v358.5: raflar kitap da alır → tur: 'sinema' | 'dizi' | 'kitap'. Kitaplarda tmdbId alanı
// sitenin kitap kataloğundaki kimliği (metin) taşır; film/dizide TMDB kimliği (sayı).
// Okuma: tüm raflar 15 dk önbellek (v358.12: 1 saatti — başka cihazda kurulan raf geç görünüyordu).
// Raflar sayfasındaki ↻ düğmesi önbelleği hemen temizler.
export const NIS_EN_AZ = 3
export const NIS_EN_COK = 10

export function tumNisRaflariGetir() {
  return onbellekli('nisRaflar', 'tum', 15 * DAKIKA, async () => {
    const s = await getDocs(collection(db, 'nisRaflar'))
    return s.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.olusturma?.toMillis?.() || 0) - (a.olusturma?.toMillis?.() || 0))
  })
}

const filmleriTemizle = (filmler) =>
  filmler.slice(0, NIS_EN_COK).map((f) => ({
    tmdbId: f.tur === 'kitap' ? String(f.tmdbId).slice(0, 80) : Number(f.tmdbId),
    tur: f.tur === 'dizi' || f.tur === 'kitap' ? f.tur : 'sinema',
    baslik: String(f.baslik || '').slice(0, 200),
    yil: String(f.yil || '').slice(0, 4),
    posterUrl: String(f.posterUrl || '').slice(0, 300),
    not: String(f.not || '').slice(0, 220),
    ...(f.tur === 'kitap' && f.yazar ? { yazar: String(f.yazar).slice(0, 120) } : {}),
  }))

export async function nisRafOlustur(ben, toplulukId, { baslik, giris, filmler }) {
  onbellegiTemizle('nisRaflar')
  const ref = await addDoc(collection(db, 'nisRaflar'), {
    secenId: ben.uid,
    secenAdi: String(ben.ad || 'Üye').slice(0, 60),
    secenAvatar: String(ben.avatarUrl || '').slice(0, 500),
    toplulukId,
    baslik: String(baslik || '').trim().slice(0, 80),
    giris: String(giris || '').slice(0, 600),
    filmler: filmleriTemizle(filmler),
    olusturma: serverTimestamp(),
    guncelleme: serverTimestamp(),
  })
  return ref.id
}

export async function nisRafGuncelle(id, { baslik, giris, filmler }) {
  onbellegiTemizle('nisRaflar')
  await updateDoc(doc(db, 'nisRaflar', id), {
    baslik: String(baslik || '').trim().slice(0, 80),
    giris: String(giris || '').slice(0, 600),
    filmler: filmleriTemizle(filmler),
    guncelleme: serverTimestamp(),
  })
}

export async function nisRafSil(id) {
  onbellegiTemizle('nisRaflar')
  await deleteDoc(doc(db, 'nisRaflar', id))
}

// Ana sayfa vitrini: her gün bir başka raf (gün içinde sabit, rastgele titreşmez)
export function gununRafi(raflar) {
  if (!raflar.length) return null
  const gun = Math.floor(Date.now() / 864e5)
  return raflar[gun % raflar.length]
}

export function nisRaflarOnbelleginiTemizle() {
  onbellegiTemizle('nisRaflar')
}
