import { useEffect, useState } from 'react'
import { collection, doc, getCountFromServer, getDoc, getDocs } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, DAKIKA } from '../utils/sureliOnbellek.js'

// Bir hedef kullanıcı için takip durumu + takipçi/takip edilen sayıları
export function useTakip(hedefUid, benUid) {
  const [takipEdiyorMu, setTakipEdiyorMu] = useState(false)
  const [takipciSayisi, setTakipciSayisi] = useState(0)
  const [takipEdilenSayisi, setTakipEdilenSayisi] = useState(0)
  const [yukleniyor, setYukleniyor] = useState(true)

  useEffect(() => {
    let iptal = false
    async function getir() {
      if (!hedefUid) return
      setYukleniyor(true)
      // Yalnızca sayı gerekiyor → belgeleri değil sayımı oku (1000 belgeye kadar 1 okuma).
      const [takipciSnap, takipEdilenSnap] = await Promise.all([
        getCountFromServer(collection(db, 'kullanicilar', hedefUid, 'takipciler')),
        getCountFromServer(collection(db, 'kullanicilar', hedefUid, 'takipEdilenler')),
      ])
      if (iptal) return
      setTakipciSayisi(takipciSnap.data().count)
      setTakipEdilenSayisi(takipEdilenSnap.data().count)

      if (benUid) {
        const benSnap = await getDoc(doc(db, 'kullanicilar', hedefUid, 'takipciler', benUid))
        if (!iptal) setTakipEdiyorMu(benSnap.exists())
      }
      if (!iptal) setYukleniyor(false)
    }
    getir()
    return () => {
      iptal = true
    }
  }, [hedefUid, benUid])

  return { takipEdiyorMu, setTakipEdiyorMu, takipciSayisi, takipEdilenSayisi, yukleniyor }
}

// Bir kullanıcının takip ettiği kişilerin uid listesi (kişiselleştirilmiş akış için)
// Ana sayfa + akış her açılışta tüm listeyi okumasın → 30 dk önbellek; takip et/bırak temizler.
export function takipEdilenUidleriGetir(uid) {
  return onbellekli('takipEdilenler', uid, 30 * DAKIKA, async () => {
    const snap = await getDocs(collection(db, 'kullanicilar', uid, 'takipEdilenler'))
    return snap.docs.map((d) => d.id)
  })
}

// Bir kullanıcının takip ettiği kişilerin profil bilgilerini (avatar/isim) getirir —
// profildeki "Takip Ettiklerin" avatar ızgarası için.
export async function takipEdilenProfilleriGetir(uid, enFazla = 12) {
  const uidler = await takipEdilenUidleriGetir(uid)
  const kisitli = uidler.slice(0, enFazla)
  const profiller = await Promise.all(
    kisitli.map(async (u) => {
      const snap = await getDoc(doc(db, 'kullanicilar', u))
      return snap.exists() ? { uid: u, ...snap.data() } : null
    })
  )
  return profiller.filter(Boolean)
}
