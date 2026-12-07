import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, SAAT } from './sureliOnbellek.js'

// 📚 Raf Seçkisi (Criterion "Closet Picks" uyarlaması) — v342: her ay, topluluk üyesi olan HERKES
// kendi rafını (5 yapım + kısa notlar) yayınlayabilir. Ayda kişi başına bir raf.
//   rafSeckileri/{YYYY-AA}_{uid} → { ay, secenId, secenAdi, secenAvatar, toplulukId, baslik, giris,
//                                    filmler:[{tmdbId, tur, baslik, yil, posterUrl, not}], olusturma, guncelleme }
// (v341'de yönetici atamalı eski belgeler {YYYY-AA} kimliğiyle duruyor; aynı biçimde okunur.)
// Okuma: tüm raflar (ayda birkaç belge) 1 saat önbellek → ana sayfa çoğu açılışta 0 okuma.
export const RAF_BOYU = 5
export const buAy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const ayAdi = (ay) => {
  const [y, m] = ay.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
}
export const rafId = (ay, uid) => `${ay}_${uid}`

export function tumSeckileriGetir() {
  return onbellekli('rafSeckisi', 'tum', SAAT, async () => {
    const s = await getDocs(collection(db, 'rafSeckileri'))
    return s.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => b.ay.localeCompare(a.ay) || (b.guncelleme?.toMillis?.() || 0) - (a.guncelleme?.toMillis?.() || 0))
  })
}

const filmleriTemizle = (filmler) =>
  filmler.slice(0, RAF_BOYU).map((f) => ({
    tmdbId: Number(f.tmdbId),
    tur: f.tur === 'dizi' ? 'dizi' : 'sinema',
    baslik: String(f.baslik || '').slice(0, 200),
    yil: String(f.yil || '').slice(0, 4),
    posterUrl: String(f.posterUrl || '').slice(0, 300),
    not: String(f.not || '').slice(0, 220),
  }))

// Yeni raf (bu ay benim rafım yoksa)
export async function rafOlustur(ay, ben, toplulukId, { baslik, giris, filmler }) {
  onbellegiTemizle('rafSeckisi')
  await setDoc(doc(db, 'rafSeckileri', rafId(ay, ben.uid)), {
    ay,
    secenId: ben.uid,
    secenAdi: String(ben.ad || 'Üye').slice(0, 60),
    secenAvatar: String(ben.avatarUrl || '').slice(0, 500),
    toplulukId,
    baslik: String(baslik || '').slice(0, 80),
    giris: String(giris || '').slice(0, 600),
    filmler: filmleriTemizle(filmler),
    olusturma: serverTimestamp(),
    guncelleme: serverTimestamp(),
  })
}

// Var olan rafı düzenle (kimlik eski biçimde de olabilir)
export async function rafGuncelle(id, { baslik, giris, filmler }) {
  onbellegiTemizle('rafSeckisi')
  await updateDoc(doc(db, 'rafSeckileri', id), {
    baslik: String(baslik || '').slice(0, 80),
    giris: String(giris || '').slice(0, 600),
    filmler: filmleriTemizle(filmler),
    guncelleme: serverTimestamp(),
  })
}

export async function rafSil(id) {
  onbellegiTemizle('rafSeckisi')
  await deleteDoc(doc(db, 'rafSeckileri', id))
}
