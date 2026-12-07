import { lazy } from 'react'

// 🌐 Zayıf bağlantıya dayanıklı React.lazy:
//  • Sayfa kodu (JS parçası) indirilemezse 2 kez daha dener (1 sn, 3 sn arayla).
//  • Yine olmazsa ve hata "parça bulunamadı" türündeyse (site yeni sürüme geçmiş, eski sekmenin
//    istediği dosya artık yok) sayfayı BİR KEZ yeniler — sonsuz döngü olmasın diye oturumda işaretlenir.
//  • Başarısız olursa hata SayfaHataSiniri'na düşer ("Yeniden dene" düğmesi).
const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
const ISARET = 'parcaYenilendi'

export function yenidenDeneyenLazy(yukle) {
  return lazy(async () => {
    let sonHata
    for (const gecikme of [0, 1000, 3000]) {
      if (gecikme) await bekle(gecikme)
      try {
        const modul = await yukle()
        try {
          sessionStorage.removeItem(ISARET)
        } catch {
          /* yok say */
        }
        return modul
      } catch (e) {
        sonHata = e
      }
    }
    const parcaHatasi = /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|MIME type/i.test(String(sonHata?.message || sonHata))
    let yenilendi = false
    try {
      yenilendi = sessionStorage.getItem(ISARET) === '1'
    } catch {
      /* yok say */
    }
    if (parcaHatasi && navigator.onLine && !yenilendi) {
      try {
        sessionStorage.setItem(ISARET, '1')
      } catch {
        /* yok say */
      }
      window.location.reload()
      return new Promise(() => {}) // yenilenene kadar bekle
    }
    throw sonHata
  })
}
