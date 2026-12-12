import { useEffect, useState } from 'react'
import { useTavsiyeler } from './useTavsiyeler.js'
import { dijitalOtomatikGetir, otomatikTavsiyeye } from '../utils/dijitalOtomatik.js'

// v355 — Elle eklenenler (dijitalYeniCikanlar) + otomatik bulunanlar (onbellek/dijitalOtomatik).
// Sıra (v358.10): elle/otomatik ayrımı YOK — hepsi tarihe göre (en yeni önde). Elle eklenende
// ekleme tarihi, otomatikte ABD dijital çıkış tarihi kullanılır.
// Aynı film iki yerde varsa elle eklenen kazanır. Gizlenen otomatikler yalnızca
// yöneticiye (soluk hâlde, geri almak için) gösterilir.
export function useDijitalYeniCikanlar({ yonetici = false } = {}) {
  const { tavsiyeler: elle, yukleniyor, yenidenYukle: elleYenile } = useTavsiyeler('sinema', 'dijitalYeniCikanlar')
  const [otomatik, setOtomatik] = useState([])
  const [yenile, setYenile] = useState(0)

  useEffect(() => {
    let iptal = false
    dijitalOtomatikGetir()
      .then((ogeler) => !iptal && setOtomatik(ogeler.map(otomatikTavsiyeye)))
      .catch((e) => console.error('dijitalOtomatik hata:', e))
    return () => {
      iptal = true
    }
  }, [yenile])

  const elleIdler = new Set(elle.map((t) => Number(t.disId)))
  const otomatikGorunen = otomatik.filter((t) => !elleIdler.has(Number(t.disId))).filter((t) => yonetici || !t.gizli)
  const ms = (t) => t.tarih?.toMillis?.() || 0

  return {
    tavsiyeler: [...elle, ...otomatikGorunen].sort((a, b) => ms(b) - ms(a)),
    yukleniyor,
    yenidenYukle: () => {
      elleYenile()
      setYenile((n) => n + 1)
    },
  }
}
