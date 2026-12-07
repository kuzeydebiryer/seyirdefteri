import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, SAAT } from './sureliOnbellek.js'
import { kulupUyeleriniGetir } from './kulupPuanlari.js'
import { gorunenAdGetir } from './gorunenAd.js'

// 🎞️ Bir üyenin İZLEDİĞİ yapımlar (film: 'sinema', dizi: 'dizi'). Tek bir "izledim" koleksiyonu
// olmadığı için üç kaynaktan derlenir:
//   • gunlukKayitlari (günce/izleme kaydı; dizide yalnızca "başladım" olanlar sayılmaz)
//   • eserPuanlari (puan ya da ölçütlü puan verdiyse izlemiştir)
//   • izlenecekler (durum: 'tamamlandi')
// Okuma maliyeti: üyenin kayıt sayısı kadar; 6 saat önbellekte (sayfa açılışlarında tekrar okunmaz).
// Puan/günce/izlenecek yazan fonksiyonlar 'izlenenler'i temizler.
export function izlediklerimiGetir(uid, tur = 'sinema') {
  return onbellekli('izlenenler', `${uid}_${tur}`, 6 * SAAT, async () => {
    const [g, p, i] = await Promise.all([
      getDocs(query(collection(db, 'gunlukKayitlari'), where('kullaniciId', '==', uid))),
      getDocs(query(collection(db, 'eserPuanlari'), where('kullaniciId', '==', uid))),
      getDocs(query(collection(db, 'izlenecekler'), where('kullaniciId', '==', uid))),
    ])
    const kume = new Set()
    g.docs.forEach((d) => {
      const v = d.data()
      if (v.tur === tur && v.disId != null && v.olayTuru !== 'baslama') kume.add(String(v.disId))
    })
    p.docs.forEach((d) => {
      const v = d.data()
      if (v.tur === tur && v.disId != null && (v.puan != null || (v.olcutler && Object.keys(v.olcutler).length))) kume.add(String(v.disId))
    })
    i.docs.forEach((d) => {
      const v = d.data()
      if (v.tur === tur && v.disId != null && v.durum === 'tamamlandi') kume.add(String(v.disId))
    })
    return [...kume]
  })
}

// Üyenin "izleyeceklerim" listesi (henüz izlenmemiş: planlanan / izleniyor) — Birlikte Ne İzlesek? için.
export function izleyeceklerimiGetir(uid, tur = 'sinema') {
  return onbellekli('izlenenler', `plan_${uid}_${tur}`, 6 * SAAT, async () => {
    const s = await getDocs(query(collection(db, 'izlenecekler'), where('kullaniciId', '==', uid)))
    return s.docs
      .map((d) => d.data())
      .filter((v) => v.tur === tur && v.disId != null && v.durum !== 'tamamlandi')
      .map((v) => ({ disId: String(v.disId), baslik: v.baslik || '', posterUrl: v.posterUrl || '', alt: v.alt || '', yil: v.yil || '' }))
  })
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
