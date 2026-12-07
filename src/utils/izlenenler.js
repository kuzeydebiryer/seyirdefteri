import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, SAAT } from './sureliOnbellek.js'
import { kulupUyeleriniGetir } from './kulupPuanlari.js'
import { gorunenAdGetir } from './gorunenAd.js'

// 🎞️ Bir üyenin izleme kayıtları — TEK seferde okunur, sıkıştırılıp 12 saat önbellekte tutulur.
// Tek bir "izledim" koleksiyonu olmadığı için üç kaynaktan derlenir:
//   • gunlukKayitlari (günce/izleme kaydı; dizide yalnızca "başladım" olanlar sayılmaz)
//   • eserPuanlari (puan ya da ölçütlü puan verdiyse izlemiştir)
//   • izlenecekler (durum: 'tamamlandi' → izlendi; diğerleri → izleyeceklerim)
// v349 okuma düzeltmesi: önceden film ve dizi için AYRI AYRI (ve izleyeceklerim için bir kez daha)
// aynı üç koleksiyon okunuyordu → kişi başına 2–3 kat okuma. Artık hepsi bu tek özetten türetiliyor.
// Puan/günce/izlenecek yazan fonksiyonlar 'izlenenler'i temizler.
// v350: önce sunucudaki hazır özet belgesine bakılır (izlemeOzetleri/{uid}, Cloud Function'larla
// güncel tutulur) → 1 okuma. Belge henüz yoksa (ilk kurulum yapılmadıysa) eski yönteme düşülür.
function kayitOzeti(uid) {
  return onbellekli('izlenenler', `ozet_${uid}`, 12 * SAAT, async () => {
    try {
      const oz = await getDoc(doc(db, 'izlemeOzetleri', uid))
      if (oz.exists()) {
        const v = oz.data()
        return {
          g: [...(v.sinema || []).map((id) => ['sinema', id]), ...(v.dizi || []).map((id) => ['dizi', id])],
          p: [],
          i: Object.entries(v.plan || {}).map(([k, [baslik, posterUrl, alt, yil]]) => {
            const [tur, disId] = k.split('_')
            return [tur, disId, 0, baslik, posterUrl, alt, yil]
          }),
        }
      }
    } catch {
      /* özet okunamazsa eski yönteme düş */
    }
    const [g, p, i] = await Promise.all([
      getDocs(query(collection(db, 'gunlukKayitlari'), where('kullaniciId', '==', uid))),
      getDocs(query(collection(db, 'eserPuanlari'), where('kullaniciId', '==', uid))),
      getDocs(query(collection(db, 'izlenecekler'), where('kullaniciId', '==', uid))),
    ])
    const filmDizi = (v) => (v.tur === 'sinema' || v.tur === 'dizi') && v.disId != null
    return {
      g: g.docs.map((d) => d.data()).filter((v) => filmDizi(v) && v.olayTuru !== 'baslama').map((v) => [v.tur, String(v.disId)]),
      p: p.docs
        .map((d) => d.data())
        .filter((v) => filmDizi(v) && (v.puan != null || (v.olcutler && Object.keys(v.olcutler).length)))
        .map((v) => [v.tur, String(v.disId)]),
      i: i.docs
        .map((d) => d.data())
        .filter(filmDizi)
        .map((v) => [v.tur, String(v.disId), v.durum === 'tamamlandi' ? 1 : 0, v.baslik || '', v.posterUrl || '', v.alt || '', v.yil || '']),
    }
  })
}

export async function izlediklerimiGetir(uid, tur = 'sinema') {
  const o = await kayitOzeti(uid)
  const kume = new Set()
  o.g.forEach(([t, id]) => t === tur && kume.add(id))
  o.p.forEach(([t, id]) => t === tur && kume.add(id))
  o.i.forEach(([t, id, bitti]) => t === tur && bitti && kume.add(id))
  return [...kume]
}

// Üyenin "izleyeceklerim" listesi (henüz izlenmemiş) — Birlikte Ne İzlesek? için.
export async function izleyeceklerimiGetir(uid, tur = 'sinema') {
  const o = await kayitOzeti(uid)
  return o.i
    .filter(([t, , bitti]) => t === tur && !bitti)
    .map(([, disId, , baslik, posterUrl, alt, yil]) => ({ disId, baslik, posterUrl, alt, yil }))
}

// Kullanıcının üye olduğu topluluklar: [{ id, ad }] — 6 saat önbellek.
export function uyeOldugumKulupler(uid) {
  return onbellekli('kulupArkadaslari', `kulupler_${uid}`, 6 * SAAT, async () => {
    const topluluklar = await getDocs(collection(db, 'topluluklar'))
    const benimkiler = []
    await Promise.all(
      topluluklar.docs.map(async (t) => {
        const uye = await getDoc(doc(db, 'topluluklar', t.id, 'uyeler', uid))
        if (uye.exists()) benimkiler.push({ id: t.id, ad: t.data().ad || 'Kulüp', tur: t.data().tur || '' })
      })
    )
    return benimkiler
  })
}

export function kulupArkadaslariniGetir(uid) {
  return onbellekli('kulupArkadaslari', uid, 6 * SAAT, async () => {
    const benimkiler = await uyeOldugumKulupler(uid)
    const kisiler = new Map()
    for (const k of benimkiler) {
      const uyeler = await kulupUyeleriniGetir(k.id)
      uyeler.forEach((u) => {
        const mevcut = kisiler.get(u.uid) || { uid: u.uid, ad: gorunenAdGetir(u, 'Üye'), avatarUrl: u.avatarUrl || '', kulupler: [] }
        mevcut.kulupler.push(k.ad)
        kisiler.set(u.uid, mevcut)
      })
    }
    if (!kisiler.has(uid)) {
      const ben = await getDoc(doc(db, 'kullanicilar', uid))
      kisiler.set(uid, { uid, ad: gorunenAdGetir(ben.data(), 'Ben'), avatarUrl: ben.data()?.avatarUrl || '', kulupler: [] })
    }
    return [...kisiler.values()]
  })
}
