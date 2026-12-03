import { useEffect, useState } from 'react'
import { collection, getDocs, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, DAKIKA } from '../utils/sureliOnbellek.js'

// Tüm topluluklardaki gelecek etkinlikleri getirir (küresel Etkinlikler sayfasında
// Film/Kitap Kulübü altında göstermek için). Artık üst seviye bir koleksiyon
// olduğu için basit bir sorgu — özel bir indeks gerekmiyor.
// Okuma maliyeti: ana sayfada 3 bileşen aynı listeyi istiyor → tek istek, 10 dk önbellek.
// Etkinlik ekleme/düzenleme/katılım (gelecekEtkinlik.js) önbelleği temizler.
export function tumGelecekEtkinlikleriGetir() {
  return onbellekli('gelecekEtkinlikler', 'tum', 10 * DAKIKA, async () => {
    const snap = await getDocs(query(collection(db, 'gelecekEtkinlikler'), orderBy('tarih', 'asc')))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

export function useTumGelecekEtkinlikler() {
  const [etkinlikler, setEtkinlikler] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [hata, setHata] = useState('')

  useEffect(() => {
    let iptal = false
    setYukleniyor(true)
    tumGelecekEtkinlikleriGetir()
      .then((liste) => !iptal && setEtkinlikler(liste))
      .catch((e) => {
        console.error('useTumGelecekEtkinlikler hata:', e.code, e.message, e)
        if (!iptal) setHata(`${e.code || ''} ${e.message}`)
      })
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [])

  return { etkinlikler, yukleniyor, hata }
}
