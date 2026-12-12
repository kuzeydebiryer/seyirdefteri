import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import RafGorunumu from './RafGorunumu.jsx'
import { ayAdi, buAy, tumSeckileriGetir } from '../utils/rafSeckisi.js'
import SinemaIkon from './SinemaIkon.jsx'
import { gununRafi, tumNisRaflariGetir } from '../utils/nisRaflar.js'

// 📚 Ana sayfa: bu ayın rafları (yoksa en son ayın). Birden çok raf varsa üye adlarıyla sekmeler.
// Altında "🎭 Bu akşam ne izlesem?" kısayolu. Okuma: 1 saat önbellekli tek liste.
// v358: altIcerik — Günün Rafı'nın hemen altına yerleşen içerik (ana sayfada Film Tavsiyeleri)
export default function AnasayfaRafSeckisi({ altIcerik = null }) {
  const { kullanici } = useAuth()
  const [seckiler, setSeckiler] = useState(null)
  const [secili, setSecili] = useState(0)
  const [nisRaflar, setNisRaflar] = useState([])
  useEffect(() => {
    if (!kullanici) return
    tumSeckileriGetir().then(setSeckiler).catch(() => setSeckiler([]))
    // v356: Niş Raflar'dan "günün rafı" (1 saat önbellek)
    tumNisRaflariGetir().then(setNisRaflar).catch(() => setNisRaflar([]))
  }, [kullanici])
  if (!kullanici) return null
  if (seckiler === null) return altIcerik

  const dolu = seckiler.filter((s) => s.filmler?.length)
  const ay = dolu.some((s) => s.ay === buAy()) ? buAy() : dolu[0]?.ay
  const raflar = dolu.filter((s) => s.ay === ay)
  const raf = raflar[Math.min(secili, raflar.length - 1)]
  const sayfa = ay === buAy() ? '/raf-seckisi' : `/raf-seckisi/${ay}`
  const gunun = gununRafi(nisRaflar.filter((r) => r.filmler?.length))

  return (
    <section className="my-6">
      {raf ? (
        <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[10px] uppercase tracking-widest text-gise">
              <SinemaIkon ad="raf" className="-mt-0.5 mr-1 h-3.5 w-3.5" />Raf Seçkisi · {ayAdi(ay)}
              {raflar.length > 1 && ` · ${raflar.length} raf`}
            </p>
            <Link to={sayfa} className="shrink-0 text-[11px] text-deniz hover:underline">
              Notlarıyla gör →
            </Link>
          </div>
          {raflar.length > 1 && (
            <div className="mb-1 flex flex-wrap gap-1">
              {raflar.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSecili(i)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] ring-1 ${raf.id === r.id ? 'bg-gise text-kagit ring-gise' : 'bg-kagit text-murekkep ring-cizgi'}`}
                >
                  {r.secenId === kullanici.uid ? 'Sen' : r.secenAdi}
                </button>
              ))}
            </div>
          )}
          <Link to={sayfa} className="block truncate font-baslik text-lg text-murekkep hover:text-deniz">
            {raf.baslik || 'Raf seçkisi'} <span className="text-xs text-kraft">· {raf.secenId === kullanici.uid ? 'Sen' : raf.secenAdi}</span>
          </Link>
          <RafGorunumu filmler={raf.filmler} notlar={false} />
        </div>
      ) : (
        <Link to="/raf-seckisi" className="block rounded-sm bg-kagitKoyu p-3 text-sm text-murekkep ring-1 ring-cizgi hover:text-deniz">
          <SinemaIkon ad="raf" className="-mt-0.5 mr-1.5 h-5 w-5 text-gise" />Raf Seçkisi: bu ay rafından 5 yapım seç ve paylaş →
        </Link>
      )}
      {gunun ? (
        <div className="mt-3 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[10px] uppercase tracking-widest text-gise">
              <SinemaIkon ad="raf" className="-mt-0.5 mr-1 h-3.5 w-3.5" />Günün Rafı · {nisRaflar.length} niş raf
            </p>
            <Link to="/raflar" className="shrink-0 text-[11px] text-deniz hover:underline">
              Tüm raflar →
            </Link>
          </div>
          <Link to={`/raflar/${gunun.id}`} className="block truncate font-baslik text-lg text-murekkep hover:text-deniz">
            {gunun.baslik} <span className="text-xs text-kraft">· {gunun.secenId === kullanici.uid ? 'Sen' : gunun.secenAdi}</span>
          </Link>
          <RafGorunumu filmler={gunun.filmler} notlar={false} kucuk />
        </div>
      ) : (
        <Link to="/raflar" className="mt-2 block text-xs text-deniz hover:underline">
          ＋ Niş bir raf kur (ör. “Trenlerde geçen filmler”) →
        </Link>
      )}
      {altIcerik && <div className="mt-6">{altIcerik}</div>}
      <Link
        to="/ruh-haline-gore"
        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-kagitKoyu px-3 py-1.5 text-xs text-murekkep ring-1 ring-cizgi hover:text-deniz"
      >
        <SinemaIkon ad="secim" className="h-4 w-4 text-gise" /> Bu akşam ne izlesem? <span className="text-kraft">Ruh hâline göre ara</span>
      </Link>
    </section>
  )
}
