import SinemaIkon from '../components/SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { haberSayfasiGetir } from '../utils/haber.js'
import { useAuth } from '../context/AuthContext.jsx'
import HaberBolumu from '../components/HaberBolumu.jsx'

const KATEGORILER = [
  { id: '', etiket: 'Tümü', ikon: '📰' },
  { id: 'sinema', etiket: 'Film', ikon: '🎬' },
  { id: 'dizi', etiket: 'Dizi', ikon: '📺' },
  { id: 'kitap', etiket: 'Kitap', ikon: '📚' },
  { id: 'kisi', etiket: 'Oyuncu', ikon: '🎭' },
  { id: 'kultur-sanat', etiket: 'Kültür-Sanat', ikon: '🎨' },
]

// Haber ekleme kategorisi seçicisi "Tümü" hariç tüm gerçek kategorileri
// listeler — bkz. HaberBolumu'nun kategoriSecenekleri prop'u.
const EKLEME_KATEGORILERI = KATEGORILER.filter((k) => k.id)

function tarihGoster(deger) {
  if (!deger) return ''
  const d = typeof deger?.toDate === 'function' ? deger.toDate() : new Date(deger)
  if (isNaN(d.getTime())) return ''
  const bugun = new Date()
  if (d.toDateString() === bugun.toDateString()) return `Bugün ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Film/Dizi/Kitap/Oyuncu sayfalarındaki HaberBolumu'nun "Tümünü Gör"
// linklerinin gittiği yer — üst menüye eklenmedi (kasıtlı), sadece oradan
// erişiliyor. Kategoriler arası filtre burada, sayfa başına bölünmeden
// tüm listeyi kategoriye göre süzüyor. 20'şer sayfalanıyor (bkz. haber.js).
export default function Haberler() {
  const { profil } = useAuth()
  const [aramaParametreleri, setAramaParametreleri] = useSearchParams()
  const kategori = aramaParametreleri.get('kategori') || ''
  const [haberler, setHaberler] = useState(null)
  const [sonBelge, setSonBelge] = useState(null)
  const [hepsiYuklendiMi, setHepsiYuklendiMi] = useState(false)
  const [dahaFazlaYukleniyor, setDahaFazlaYukleniyor] = useState(false)

  const [yenile, setYenile] = useState(0)

  useEffect(() => {
    setHaberler(null)
    haberSayfasiGetir(kategori || undefined).then(({ liste, sonBelge, hepsiYuklendiMi }) => {
      setHaberler(liste)
      setSonBelge(sonBelge)
      setHepsiYuklendiMi(hepsiYuklendiMi)
    })
  }, [kategori, yenile])

  async function dahaFazlaYukle() {
    setDahaFazlaYukleniyor(true)
    try {
      const sonuc = await haberSayfasiGetir(kategori || undefined, sonBelge)
      setHaberler((onceki) => [...onceki, ...sonuc.liste])
      setSonBelge(sonuc.sonBelge)
      setHepsiYuklendiMi(sonuc.hepsiYuklendiMi)
    } finally {
      setDahaFazlaYukleniyor(false)
    }
  }

  function kategoriSec(id) {
    const yeni = new URLSearchParams()
    if (id) yeni.set('kategori', id)
    setAramaParametreleri(yeni)
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="gazete" className="h-7 w-7 text-gise" /> Haberler</h1>
        {profil?.yonetici && (
          <Link to="/haber-onay-yonetim" className="text-xs text-kraft hover:text-deniz">
            🛠 Haber Yönetimi
          </Link>
        )}
      </div>
      <p className="mb-6 text-sm text-kraft">Film, dizi, kitap ve oyuncu dünyasından topluluğun paylaştığı haberler.</p>

      <div className="mb-6 flex flex-wrap gap-2">
        {KATEGORILER.map((k) => (
          <button
            key={k.id}
            onClick={() => kategoriSec(k.id)}
            className={`rounded-full px-3 py-1 text-xs font-govde ring-1 ${
              kategori === k.id ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagitKoyu text-kraft ring-cizgi'
            }`}
          >
            {k.ikon} {k.etiket}
          </button>
        ))}
      </div>

      <HaberBolumu
        kategoriSecenekleri={EKLEME_KATEGORILERI}
        listeGizli
        haberler={[]}
        yenidenYukle={() => setYenile((n) => n + 1)}
      />

      {haberler === null && <p className="text-sm text-kraft">Yükleniyor...</p>}
      {haberler !== null && haberler.length === 0 && <p className="text-sm text-kraft">Bu kategoride henüz haber yok.</p>}

      <div className="space-y-2">
        {haberler?.map((h) => {
          const gorsel = h.gorselUrl || h.ilgiliPosterUrl
          const katIkon = KATEGORILER.find((k) => k.id === h.kategori)?.ikon || '📰'
          return (
            <Link key={h.id} to={`/haber/${h.id}`} className="flex gap-3 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi hover:ring-deniz/50">
              <div className="h-16 w-24 shrink-0 overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi sm:h-20 sm:w-28">
                {gorsel ? (
                  <img src={gorsel} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg text-kraft"><SinemaIkon ad="gazete" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" /></div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase tracking-widest text-kraft">
                  {katIkon} {KATEGORILER.find((k) => k.id === h.kategori)?.etiket}
                </p>
                <p className="font-govde text-sm font-medium text-murekkep line-clamp-2">
                  {h.oneCikan && <span title="Öne çıkan"><SinemaIkon ad="yildiz" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" /></span>}
                  {h.baslik}
                </p>
                <p className="mt-1 text-[11px] text-kraft">
                  {h.ekleyenAdi} · {tarihGoster(h.tarih)}
                </p>
              </div>
            </Link>
          )
        })}
      </div>

      {haberler && haberler.length > 0 && !hepsiYuklendiMi && (
        <button
          onClick={dahaFazlaYukle}
          disabled={dahaFazlaYukleniyor}
          className="mt-4 rounded-sm bg-kagitKoyu px-4 py-2 font-govde text-xs text-kraft ring-1 ring-cizgi hover:text-murekkep disabled:opacity-40"
        >
          {dahaFazlaYukleniyor ? 'Yükleniyor...' : 'Daha Fazla Yükle'}
        </button>
      )}
    </div>
  )
}
