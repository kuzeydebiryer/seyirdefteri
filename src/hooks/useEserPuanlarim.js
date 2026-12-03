import { useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, DAKIKA } from '../utils/sureliOnbellek.js'

// Kullanıcının günce yazmadan doğrudan eser sayfasından verdiği tüm puanları getirir.
// Okuma maliyeti: puan sayısı yüzlerce/binlerce olabilir ve profil her açıldığında hepsi
// okunuyordu → 15 dk önbellek. Puan verme/kaldırma (eserPuani.js) önbelleği temizler.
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
    onbellekli('eserPuanlarim', uid, 15 * DAKIKA, async () => {
      const snap = await getDocs(query(collection(db, 'eserPuanlari'), where('kullaniciId', '==', uid)))
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    })
      .then((liste) => !iptal && setPuanlar(liste))
      .catch((e) => console.error('useEserPuanlarim hata:', e))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [uid])

  return { puanlar, yukleniyor }
}
