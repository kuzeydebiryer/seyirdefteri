import { useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from '../utils/sureliOnbellek.js'

// Okuma maliyeti: liste 15 dk önbellekte tutulur (ana sayfa ↔ film sayfası gidip gelince
// tekrar okunmaz). Ekleme/silme sonrası bileşenler yenidenYukle() çağırır → önbellek temizlenir.
export function useTavsiyeler(tur, koleksiyon = 'tavsiyeler') {
  const [tavsiyeler, setTavsiyeler] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [yenile, setYenile] = useState(0)

  useEffect(() => {
    let iptal = false
    setYukleniyor(true)
    onbellekli(`tavsiye_${koleksiyon}`, tur, 15 * DAKIKA, async () => {
      const snap = await getDocs(query(collection(db, koleksiyon), where('tur', '==', tur)))
      const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      liste.sort((a, b) => (b.tarih?.toMillis?.() || 0) - (a.tarih?.toMillis?.() || 0))
      return liste
    })
      .then((liste) => !iptal && setTavsiyeler(liste))
      .catch((e) => console.error('useTavsiyeler hata:', e))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [tur, koleksiyon, yenile])

  return {
    tavsiyeler,
    yukleniyor,
    yenidenYukle: () => {
      onbellegiTemizle(`tavsiye_${koleksiyon}`)
      setYenile((n) => n + 1)
    },
  }
}
