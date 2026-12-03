import { useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from '../utils/sureliOnbellek.js'

// Okuma maliyeti: 15 dk önbellek; izlenecek.js'deki tüm yazmalar 'izlenecekler'i temizler.
export function useIzlenecekler(uid) {
  const [izlenecekler, setIzlenecekler] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [yenile, setYenile] = useState(0)

  useEffect(() => {
    if (!uid) {
      setYukleniyor(false)
      return
    }
    let iptal = false
    setYukleniyor(true)
    onbellekli('izlenecekler', `kullanici_${uid}`, 15 * DAKIKA, async () => {
      const snap = await getDocs(query(collection(db, 'izlenecekler'), where('kullaniciId', '==', uid)))
      const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      liste.sort((a, b) => (b.eklemeTarihi?.toMillis?.() || 0) - (a.eklemeTarihi?.toMillis?.() || 0))
      return liste
    })
      .then((liste) => !iptal && setIzlenecekler(liste))
      .catch((e) => console.error('useIzlenecekler hata:', e))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [uid, yenile])

  return {
    izlenecekler,
    yukleniyor,
    yenidenYukle: () => {
      onbellegiTemizle('izlenecekler')
      setYenile((n) => n + 1)
    },
  }
}
