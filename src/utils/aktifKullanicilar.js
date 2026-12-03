import { collection, getDocs, limit, orderBy, query, where, Timestamp } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, DAKIKA } from './sureliOnbellek.js'

// "sonGorulme" alanı AuthContext.jsx'te throttle'lı olarak (15 dakikada bir)
// güncelleniyor. Tek alanlı aralık + sıralama (bileşik indeks gerekmez).
// Okuma maliyeti: en çok 24 kişi, 10 dk önbellek (her ana sayfa açılışında tekrar okunmaz).
export function bugunAktifOlanlariGetir() {
  const gunBaslangici = new Date()
  gunBaslangici.setHours(0, 0, 0, 0)
  return onbellekli('bugunAktif', gunBaslangici.toISOString().slice(0, 10), 10 * DAKIKA, async () => {
    const q = query(
      collection(db, 'kullanicilar'),
      where('sonGorulme', '>=', Timestamp.fromDate(gunBaslangici)),
      orderBy('sonGorulme', 'desc'),
      limit(24)
    )
    const snap = await getDocs(q)
    // Yalnızca ekranda gereken alanlar saklanır (localStorage'a tüm profil yazılmasın).
    return snap.docs.map((d) => {
      const v = d.data()
      return { id: d.id, adSoyad: v.adSoyad, kullaniciAdi: v.kullaniciAdi, gorunumTercihi: v.gorunumTercihi, avatarUrl: v.avatarUrl }
    })
  })
}
