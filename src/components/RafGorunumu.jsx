import { Link } from 'react-router-dom'

// v358.5: raflarda kitap da olabilir (Niş Raflar)
const eserTuru = (f) => (f.tur === 'dizi' || f.tur === 'kitap' ? f.tur : 'sinema')
const eserYolu = (f) => `/${{ sinema: 'film', dizi: 'dizi', kitap: 'kitap' }[eserTuru(f)]}/${f.tmdbId}`

// 📚 Raf görünümü: afişler ahşap bir rafın üzerinde ayakta durur (Criterion "Closet" hissi).
// kucuk: ana sayfa vitrini / arşiv için sıkı görünüm (notlar gizli).
export default function RafGorunumu({ filmler, izlenenler, notlar = true, kucuk = false, ekleBileseni }) {
  // v358.14: kitaplar + raf tahtası BİRLİKTE yatay kayar; dış kutu sayfayı asla genişletmez
  // (min-w-0 — 10 eserli raflar telefonda sayfa düzenini bozuyordu).
  return (
    <div className="min-w-0 max-w-full">
      <div className="overflow-x-auto overscroll-x-contain">
      <div className="inline-flex min-w-full flex-col">
      <div className={`flex items-end ${kucuk ? 'gap-2' : 'gap-3 sm:gap-4'} px-2 pt-2`}>
        {filmler.map((f, i) => {
          const anahtar = `${eserTuru(f)}_${f.tmdbId}`
          const izledi = izlenenler?.has(anahtar)
          return (
            <Link
              key={anahtar}
              to={eserYolu(f)}
              className={`${kucuk ? 'w-16 sm:w-20' : 'w-24 sm:w-28'} relative shrink-0 transition-transform hover:-translate-y-1`}
              title={f.baslik}
            >
              <div style={{ transform: `rotate(${[-1.5, 0.8, -0.6, 1.2, -1][i % 5]}deg)` }} className="aspect-[2/3] overflow-hidden rounded-[2px] bg-kagitKoyu shadow-[0_6px_10px_-4px_rgba(0,0,0,.55)] ring-1 ring-black/20">
                {f.posterUrl && <img src={f.posterUrl} alt={f.baslik} className="h-full w-full object-cover" loading="lazy" />}
              </div>
              {izledi && <span className="absolute right-1 top-1 rounded-full bg-gise px-1.5 text-[10px] font-bold text-kagit shadow">✓</span>}
            </Link>
          )
        })}
      </div>
      {/* raf tahtası (kitaplarla birlikte kayar) */}
      <div
        className="relative h-3 w-full rounded-[2px]"
        style={{ background: 'linear-gradient(180deg, #9a6b3f 0%, #7a5230 55%, #5c3b20 100%)', boxShadow: '0 6px 10px -6px rgba(0,0,0,.6)' }}
      />
      </div>
      </div>
      {notlar && (
        <ol className="mt-4 space-y-3">
          {filmler.map((f, i) => (
            <li key={`${f.tur}_${f.tmdbId}`} className="flex gap-3">
              <span className="w-5 shrink-0 font-baslik text-lg leading-none text-gise">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <Link to={eserYolu(f)} className="text-sm font-semibold text-murekkep hover:text-deniz">
                  {f.baslik} {f.yil && <span className="font-normal text-kraft">({f.yil})</span>}
                  {f.tur === 'dizi' && <span className="ml-1 text-[10px] text-kraft">dizi</span>}
                  {f.tur === 'kitap' && <span className="ml-1 text-[10px] text-kraft">kitap{f.yazar ? ` · ${f.yazar}` : ''}</span>}
                </Link>
                {f.not && <p className="mt-0.5 text-sm italic leading-snug text-murekkep/90">“{f.not}”</p>}
                {ekleBileseni && ekleBileseni(f)}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
