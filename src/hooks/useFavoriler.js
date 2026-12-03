import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { favoriDokIdOlustur } from '../utils/favori.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from '../utils/sureliOnbellek.js'

// Bir kullanıcının tüm favorilerini getirir (tur filtresi opsiyonel).
// Okuma maliyeti: profil sayfası bu hook'u 4 kez (tümü + film + kitap + sekme) çağırıyordu,
// her biri ayrı sorgu → artık kullanıcının tüm favorileri TEK sorguyla okunur, 15 dk
// önbellekte tutulur ve tür filtresi istemcide uygulanır. favori.js yazınca temizler.
export function kullaniciFavorileriniGetir(uid) {
  return onbellekli('favoriler', uid, 15 * DAKIKA, async () => {
    const snap = await getDocs(query(collection(db, 'favoriler'), where('kullaniciId', '==', uid)))
    const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    liste.sort((a, b) => (b.eklemeTarihi?.toMillis?.() || 0) - (a.eklemeTarihi?.toMillis?.() || 0))
    return liste
  })
}

export function useFavoriler(uid, tur) {
  const [favoriler, setFavoriler] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [yenile, setYenile] = useState(0)

  useEffect(() => {
    if (!uid) {
      setYukleniyor(false)
      return
    }
    let iptal = false
    setYukleniyor(true)
    kullaniciFavorileriniGetir(uid)
      .then((liste) => !iptal && setFavoriler(tur ? liste.filter((f) => f.tur === tur) : liste))
      .catch((e) => console.error('useFavoriler hata:', e))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [uid, tur, yenile])

  return {
    favoriler,
    yukleniyor,
    yenidenYukle: () => {
      onbellegiTemizle('favoriler')
      setYenile((n) => n + 1)
    },
  }
}

// Belirli bir eserin/kişinin favorilerde olup olmadığını kontrol eder.
export async function favoriMi(uid, tur, disId) {
  if (!uid) return false
  const snap = await getDoc(doc(db, 'favoriler', favoriDokIdOlustur(uid, tur, disId)))
  return snap.exists()
}
