import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import RafGorunumu from './RafGorunumu.jsx'
import { ayAdi, buAy, tumSeckileriGetir } from '../utils/rafSeckisi.js'

// 📚 Ana sayfa: bu ayın Raf Seçkisi (yoksa en son yayınlanan). Ayda bir belge, 1 saat önbellek.
// Altında "🎭 Bu akşam ne izlesem?" kısayolu.
export default function AnasayfaRafSeckisi() {
  const { kullanici, profil } = useAuth()
  const [seckiler, setSeckiler] = useState(null)
  useEffect(() => {
    if (kullanici) tumSeckileriGetir().then(setSeckiler).catch(() => setSeckiler([]))
  }, [kullanici])
  if (!kullanici || seckiler === null) return null

  const dolu = seckiler.filter((s) => s.filmler?.length)
  const secki = dolu.find((s) => s.ay === buAy()) || dolu[0]
  const buAyYok = !seckiler.some((s) => s.ay === buAy())

  return (
    <section className="my-6">
      {secki && (
        <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <Link to={secki.ay === buAy() ? '/raf-seckisi' : `/raf-seckisi/${secki.ay}`} className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-gise">📚 Raf Seçkisi · {ayAdi(secki.ay)}</p>
              <p className="truncate font-baslik text-lg text-murekkep hover:text-deniz">
                {secki.baslik || 'Ayın rafı'} <span className="text-xs text-kraft">· {secki.secenAdi}</span>
              </p>
            </Link>
            <Link to={secki.ay === buAy() ? '/raf-seckisi' : `/raf-seckisi/${secki.ay}`} className="shrink-0 text-[11px] text-deniz hover:underline">
              Notlarıyla gör →
            </Link>
          </div>
          <RafGorunumu filmler={secki.filmler} notlar={false} />
        </div>
      )}
      {!secki && profil?.yonetici === true && buAyYok && (
        <Link to="/raf-seckisi" className="block rounded-sm bg-kagitKoyu p-3 text-sm text-murekkep ring-1 ring-cizgi hover:text-deniz">
          📚 Raf Seçkisi: bu ayın seçicisini belirle →
        </Link>
      )}
      <Link
        to="/ruh-haline-gore"
        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-kagitKoyu px-3 py-1.5 text-xs text-murekkep ring-1 ring-cizgi hover:text-deniz"
      >
        🎭 Bu akşam ne izlesem? <span className="text-kraft">Ruh hâline göre ara</span>
      </Link>
    </section>
  )
}
