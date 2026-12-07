import SinemaIkon from './SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { sonBegenilenDiziMuzikleriGetir } from '../utils/diziMuzigiBegeni.js'

// Diziler sayfasında "Beğenilen Dizi Müzikleri" şeridi — BegenilenMuziklerBolumu
// (film tarafı) ile aynı sade kalıp.
export default function BegenilenDiziMuzikleriBolumu() {
  const [muzikler, setMuzikler] = useState([])

  useEffect(() => {
    sonBegenilenDiziMuzikleriGetir(15).then(setMuzikler)
  }, [])

  if (muzikler.length === 0) return null

  return (
    <div className="mb-10">
      <h2 className="flex items-center gap-2 mb-3 font-baslik text-lg text-murekkep"><SinemaIkon ad="nota" className="h-5 w-5 text-gise" /> Beğenilen Dizi Müzikleri</h2>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {muzikler.map((m) => (
          <Link key={m.id} to={`/dizi/${m.tmdbId}`} className="shrink-0" style={{ width: 104 }}>
            <div className="aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
              {m.posterUrl ? (
                <img src={m.posterUrl} alt={m.diziBaslik} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl opacity-40"><SinemaIkon ad="nota" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" /></div>
              )}
            </div>
            <p className="mt-1 truncate text-[11px] text-murekkep">{m.diziBaslik}</p>
            <p className="truncate text-[10px] text-kraft">{m.kullaniciAdi} beğendi</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
