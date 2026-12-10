import { doc, getDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase.js'
import { onbellekli, onbellegiTemizle, SAAT } from './sureliOnbellek.js'

// v355 — "Dijitalde Yeni Çıkanlar"ın otomatik kısmı. Cloud Function her sabah
// onbellek/dijitalOtomatik belgesini günceller (TMDB, ABD dijital/VOD çıkışları).
// Tek belge → saatte en fazla 1 okuma.
export function dijitalOtomatikGetir() {
  return onbellekli('dijitalOtomatik', 'tum', SAAT, async () => {
    const s = await getDoc(doc(db, 'onbellek', 'dijitalOtomatik'))
    return s.exists() ? s.data().ogeler || [] : []
  })
}

// Otomatik öğeyi TavsiyeBolumu'nun beklediği biçime çevirir
export function otomatikTavsiyeye(o) {
  const ms = new Date(`${o.dijitalTarih}T12:00:00`).getTime() || o.eklenme || 0
  return {
    id: `oto_${o.disId}`,
    tur: 'sinema',
    disId: o.disId,
    baslik: o.baslik,
    posterUrl: o.posterUrl,
    platformEtiketi: '💻 Dijital',
    otomatik: true,
    gizli: o.gizli === true,
    dijitalTarih: o.dijitalTarih,
    tarih: { toMillis: () => ms },
  }
}

const yonet = httpsCallable(functions, 'dijitalOtomatikYonet')

export async function dijitalOtomatikIslem(islem, disId) {
  const sonuc = await yonet({ islem, disId })
  onbellegiTemizle('dijitalOtomatik')
  onbellegiTemizle('platformYeniGelenler')
  return sonuc.data
}
