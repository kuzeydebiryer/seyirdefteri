import { Component, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

// 🌐 Bir sayfa yüklenirken hata olursa (çoğunlukla zayıf internet) bütün site beyaz ekrana
// düşmesin: dostça bir mesaj + "Yeniden dene". Başka sayfaya geçince sınır kendini sıfırlar.
class Sinir extends Component {
  constructor(props) {
    super(props)
    this.state = { hata: null }
  }
  static getDerivedStateFromError(hata) {
    return { hata }
  }
  componentDidCatch(hata) {
    console.error('Sayfa hatası:', hata)
  }
  componentDidUpdate(onceki) {
    if (onceki.sifirlaAnahtari !== this.props.sifirlaAnahtari && this.state.hata) this.setState({ hata: null })
  }
  render() {
    if (!this.state.hata) return this.props.children
    const baglanti = !navigator.onLine || /fetch|network|module|chunk|offline|unavailable|deadline/i.test(String(this.state.hata?.message || ''))
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="font-baslik text-xl text-murekkep">{baglanti ? 'Bağlantı zayıf görünüyor' : 'Bu sayfa açılamadı'}</p>
        <p className="mt-2 text-sm text-kraft">
          {baglanti
            ? 'Sayfanın bir kısmı indirilemedi. İnternetin toparlanınca tekrar dene.'
            : 'Beklenmeyen bir hata oldu. Tekrar denemek çoğu zaman yeterli.'}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={() => this.setState({ hata: null })} className="rounded-sm bg-gise px-4 py-1.5 text-sm text-kagit">
            Yeniden dene
          </button>
          <button type="button" onClick={() => window.location.reload()} className="rounded-sm bg-kagitKoyu px-4 py-1.5 text-sm text-murekkep ring-1 ring-cizgi">
            Sayfayı yenile
          </button>
        </div>
      </div>
    )
  }
}

export default function SayfaHataSiniri({ children }) {
  const { pathname } = useLocation()
  return <Sinir sifirlaAnahtari={pathname}>{children}</Sinir>
}

// İnternet koptuğunda / geri geldiğinde ince bir şerit
export function BaglantiSeridi() {
  const [cevrimici, setCevrimici] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const ac = () => setCevrimici(true)
    const kapa = () => setCevrimici(false)
    window.addEventListener('online', ac)
    window.addEventListener('offline', kapa)
    return () => {
      window.removeEventListener('online', ac)
      window.removeEventListener('offline', kapa)
    }
  }, [])
  if (cevrimici) return null
  return (
    <div className="sticky top-0 z-50 bg-muhur px-3 py-1 text-center text-xs text-kagit">
      İnternet bağlantın yok ya da çok zayıf — daha önce açtığın içerikler gösteriliyor, yeniler bağlantı gelince yüklenecek.
    </div>
  )
}
