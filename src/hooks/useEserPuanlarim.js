import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, DAKIKA } from '../utils/sureliOnbellek.js'

// Kullanıcının günce yazmadan doğrudan eser sayfasından verdiği tüm puanları getirir.
// Okuma maliyeti: puan sayısı yüzlerce/binlerce olabilir ve profil her açıldığında hepsi
// okunuyordu → 6 saat önbellek (v350; önce 15 dk). Puan verme/kaldırma (eserPuani.js) önbelleği temizler.
// v351: önce sunucudaki hazır "profil vitrini" belgelerine bakılır (film/dizi/kitap → 3 okuma);
// Cloud Function'lar bunları eserPuanlari ile eşit tutar. Yoksa eski yönteme (tüm puanlar) düşülür.
const zaman = (ms) => ({ toMillis: () => ms, toDate: () => new Date(ms), seconds: Math.floor(ms / 1000), nanoseconds: 0 })
async function puanlariOku(uid) {
  try {
    const belgeler = await Promise.all(['sinema', 'dizi', 'kitap'].map((t) => getDoc(doc(db, 'profilVitrini', `${uid}_${t}`))))
    if (belgeler.some((b) => b.exists())) {
      const liste = []
      belgeler.forEach((b, i) => {
        if (!b.exists()) return
        const tur = ['sinema', 'dizi', 'kitap'][i]
        Object.entries(b.data().kayitlar || {}).forEach(([disId, [puan, posterUrl, baslik, alt, yil, tarihMs]]) => {
          const id = tur === 'kitap' ? disId : Number(disId)
          liste.push({ id: `${tur}_${id}_${uid}`, kullaniciId: uid, tur, disId: id, puan, posterUrl, baslik, alt, yil, tarih: zaman(tarihMs || 0) })
        })
      })
      return liste
    }
  } catch {
    /* vitrin okunamazsa eski yönteme düş */
  }
  const snap = await getDocs(query(collection(db, 'eserPuanlari'), where('kullaniciId', '==', uid)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export function useEserPuanlarim(uid) {
  const [puanlar, setPuanlar] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)

  useEffect(() => {
    if (!uid) {
      setYukleniyor(false)
      return
    }
    let iptal = false
    setYukleniyor(true)
    onbellekli('eserPuanlarim', uid, 6 * 60 * DAKIKA, () => puanlariOku(uid))
      .then((liste) => !iptal && setPuanlar(liste))
      .catch((e) => console.error('useEserPuanlarim hata:', e))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [uid])

  return { puanlar, yukleniyor }
}
