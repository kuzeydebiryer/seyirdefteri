// ⏱️ Süreli önbellek (okuma maliyetini düşürmek için).
// Ana sayfa gibi sık açılan sayfalardaki "son haberler, son yorumlar, aktif sezon…" gibi
// okumalar her açılışta Firestore'a gitmesin diye sonuç belirli bir süre saklanır:
//   1) bellek (aynı sekme içinde sayfa değiştirip dönünce)
//   2) localStorage (sayfa yenilense / ertesi açılışta da süre dolmadıysa)
// Aynı anda birden fazla bileşen aynı veriyi isterse tek istek gider (uçuştaki istek paylaşılır).
// Yazma işlemleri ilgili ad alanını temizler (onbellegiTemizle) → kullanıcı kendi eklediğini hemen görür.
// Veri JSON'a çevrilerek saklanır: Firestore Timestamp'leri { toMillis } biçimine geri döndürülür.

const BELLEK = new Map()
// 🛑 Okuma freni (utils/fren.js) devredeyken tüm süreler bu katsayıyla uzar (sarı 4×, kırmızı 12×).
let CARPAN = 1
export function onbellekCarpaniAyarla(n) {
  CARPAN = Math.max(1, Number(n) || 1)
}
const UCUSTA = new Map()
const ONEK = 'sureliOnbellek_'

// Timestamp → { __ts: ms } ve geri (bileşenler .toMillis()/.toDate() kullanabilsin).
function paketle(v) {
  if (v && typeof v === 'object') {
    if (typeof v.toMillis === 'function' && typeof v.seconds === 'number') return { __ts: v.toMillis() }
    if (Array.isArray(v)) return v.map(paketle)
    const o = {}
    for (const k of Object.keys(v)) o[k] = paketle(v[k])
    return o
  }
  return v
}
function ac(v) {
  if (v && typeof v === 'object') {
    if (typeof v.__ts === 'number' && Object.keys(v).length === 1) {
      const ms = v.__ts
      return { toMillis: () => ms, toDate: () => new Date(ms), seconds: Math.floor(ms / 1000), nanoseconds: 0 }
    }
    if (Array.isArray(v)) return v.map(ac)
    const o = {}
    for (const k of Object.keys(v)) o[k] = ac(v[k])
    return o
  }
  return v
}

export async function onbellekli(adAlani, anahtar, sureMs, uret) {
  const tam = `${adAlani}::${anahtar}`
  const simdi = Date.now()
  const b = BELLEK.get(tam)
  if (b && b.bitis > simdi) return b.veri
  try {
    const ham = localStorage.getItem(ONEK + tam)
    if (ham) {
      const { veri, bitis } = JSON.parse(ham)
      if (bitis > simdi) {
        const acik = ac(veri)
        BELLEK.set(tam, { veri: acik, bitis })
        return acik
      }
    }
  } catch {
    /* localStorage kapalı/bozuk olabilir */
  }
  if (UCUSTA.has(tam)) return UCUSTA.get(tam)
  const istek = (async () => {
    try {
      const veri = await uret()
      const bitis = Date.now() + sureMs * CARPAN
      BELLEK.set(tam, { veri, bitis })
      try {
        localStorage.setItem(ONEK + tam, JSON.stringify({ veri: paketle(veri), bitis }))
      } catch {
        /* dolu olabilir — bellek önbelleği yeter */
      }
      return veri
    } finally {
      UCUSTA.delete(tam)
    }
  })()
  UCUSTA.set(tam, istek)
  return istek
}

export function onbellegiTemizle(adAlani) {
  const onek = `${adAlani}::`
  ;[...BELLEK.keys()].filter((k) => k.startsWith(onek)).forEach((k) => BELLEK.delete(k))
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(ONEK + onek))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* sessizce geç */
  }
}

export const DAKIKA = 60 * 1000
export const SAAT = 60 * DAKIKA
