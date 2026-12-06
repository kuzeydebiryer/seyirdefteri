import { collection, doc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, SAAT } from './sureliOnbellek.js'

// 📚 Raf Seçkisi (Criterion "Closet Picks" uyarlaması) — her ay bir üye 5 yapımını kısa notlarla seçer.
//   rafSeckileri/{YYYY-AA} → { ay, secenId, secenAdi, secenAvatar, baslik, giris, filmler:[{tmdbId, tur, baslik, yil, posterUrl, not}], atayanId, olusturma, guncelleme }
// Ay belgesini yönetici açar (seçiciyi atar); seçici kendi rafını doldurur.
// Okuma: tüm seçkiler (ayda bir belge) 1 saat önbellek → ana sayfa vitrini çoğu açılışta 0 okuma.
export const RAF_BOYU = 5
export const buAy = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const ayAdi = (ay) => {
  const [y, m] = ay.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
}

export function tumSeckileriGetir() {
  return onbellekli('rafSeckisi', 'tum', SAAT, async () => {
    const s = await getDocs(collection(db, 'rafSeckileri'))
    return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.ay.localeCompare(a.ay))
  })
}

export async function seciciAta(ay, uye, atayanId) {
  onbellegiTemizle('rafSeckisi')
  await setDoc(doc(db, 'rafSeckileri', ay), {
    ay,
    secenId: uye.uid,
    secenAdi: String(uye.ad || 'Üye').slice(0, 60),
    secenAvatar: String(uye.avatarUrl || '').slice(0, 500),
    baslik: '',
    giris: '',
    filmler: [],
    atayanId,
    olusturma: serverTimestamp(),
    guncelleme: serverTimestamp(),
  })
}

export async function rafiKaydet(ay, { baslik, giris, filmler }) {
  onbellegiTemizle('rafSeckisi')
  await updateDoc(doc(db, 'rafSeckileri', ay), {
    baslik: String(baslik || '').slice(0, 80),
    giris: String(giris || '').slice(0, 600),
    filmler: filmler.slice(0, RAF_BOYU).map((f) => ({
      tmdbId: Number(f.tmdbId),
      tur: f.tur === 'dizi' ? 'dizi' : 'sinema',
      baslik: String(f.baslik || '').slice(0, 200),
      yil: String(f.yil || '').slice(0, 4),
      posterUrl: String(f.posterUrl || '').slice(0, 300),
      not: String(f.not || '').slice(0, 220),
    })),
    guncelleme: serverTimestamp(),
  })
}

// Sıradaki seçici önerisi: en uzun süredir seçki yapmamış üye (hiç yapmamış olan önce).
export function siradakiSecici(uyeler, seckiler) {
  const son = {}
  seckiler.forEach((s) => {
    if (!son[s.secenId] || s.ay > son[s.secenId]) son[s.secenId] = s.ay
  })
  return [...uyeler].sort((a, b) => (son[a.uid] || '0000').localeCompare(son[b.uid] || '0000'))[0] || null
}
