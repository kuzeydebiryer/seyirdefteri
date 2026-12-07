import { useState } from 'react'
import { Link } from 'react-router-dom'
import { izlediklerimiGetir, kulupArkadaslariniGetir } from '../utils/izlenenler.js'
import SinemaIkon from './SinemaIkon.jsx'
import { useFren } from '../utils/fren.js'

// 🎞️ Yönetmen/oyuncu dosyası: kişinin (vizyona girmiş) filmlerinden kaçını izledin + sıradaki
// öneriler + istenirse kulüp arkadaşlarının ilerlemesi (isteğe bağlı: okuma maliyeti yalnızca
// "Kulübü göster"e basınca, o da 6 saat önbellekli).
const POSTER = 'https://image.tmdb.org/t/p/w154'

// Yalnızca vizyona girmiş sinema filmleri; belgesel ve "kendisi" rolleri sayılmaz.
export function sayilanFilmler(isler, rol) {
  const bugun = new Date().toISOString().slice(0, 10)
  const gorulen = new Set()
  return isler.filter((is) => {
    if (is.media_type !== 'movie' || !is.release_date || is.release_date > bugun) return false
    if ((is.genre_ids || []).includes(99)) return false
    if (rol === 'oyuncu' && /\b(self|himself|herself|kendisi|narrator)\b/i.test(is.character || '')) return false
    if (gorulen.has(is.id)) return false
    gorulen.add(is.id)
    return true
  })
}

function Cubuk({ oran, renk = 'rgb(var(--gise))' }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-cizgi/60">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.round(oran * 100)}%`, background: renk }} />
    </div>
  )
}

export default function FilmografiIlerlemesi({ isler, rol, izlenenler, kullanici, kisiAdi }) {
  const [kulup, setKulup] = useState(null) // null | 'yukleniyor' | [{ad, sayi}]
  const { agirKapali } = useFren()
  const filmler = sayilanFilmler(isler, rol)
  if (!kullanici || filmler.length < 2 || !izlenenler) return null

  const izledim = filmler.filter((f) => izlenenler.has(String(f.id)))
  const oran = izledim.length / filmler.length
  const siradakiler = filmler
    .filter((f) => !izlenenler.has(String(f.id)))
    .sort((a, b) => (b.vote_count >= 100 ? b.vote_average : 0) - (a.vote_count >= 100 ? a.vote_average : 0) || (b.vote_count || 0) - (a.vote_count || 0))
    .slice(0, 4)
  const rolAdi = rol === 'yonetmen' ? 'Yönettiği' : 'Oynadığı'
  const mesaj =
    oran === 1 ? '🏆 Dosya tamam! Hepsini izledin.' : oran >= 0.75 ? 'Dosyayı kapatmana az kaldı.' : oran >= 0.4 ? 'Yarı yoldasın.' : izledim.length === 0 ? 'Bu dosyaya henüz başlamadın.' : 'Dosya yeni açıldı.'

  async function kulubuGoster() {
    setKulup('yukleniyor')
    try {
      const uyeler = await kulupArkadaslariniGetir(kullanici.uid)
      const satirlar = await Promise.all(
        uyeler.map(async (u) => {
          const k = new Set(await izlediklerimiGetir(u.uid, 'sinema'))
          return { uid: u.uid, ad: u.uid === kullanici.uid ? 'Sen' : u.ad, sayi: filmler.filter((f) => k.has(String(f.id))).length }
        })
      )
      setKulup(satirlar.sort((a, b) => b.sayi - a.sayi))
    } catch {
      setKulup([])
    }
  }

  return (
    <div className="mb-3 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <div className="flex items-center gap-3">
        <SinemaIkon ad={rol === 'yonetmen' ? 'sandalye' : 'maske'} className="h-5 w-5 text-gise" />
        <p className="shrink-0 text-sm text-murekkep">
          <b>{izledim.length}</b>
          <span className="text-kraft"> / {filmler.length}</span>
        </p>
        <Cubuk oran={oran} />
        <span className="shrink-0 text-xs font-semibold text-gise">%{Math.round(oran * 100)}</span>
      </div>
      <p className="mt-1 text-[11px] text-kraft">
        {rolAdi} {filmler.length} filmden {izledim.length} tanesini izledin. {mesaj}
      </p>

      {siradakiler.length > 0 && (
        <div className="mt-2">
          <p className="mb-1 text-[11px] uppercase tracking-wider text-kraft">Sıradakiler</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {siradakiler.map((f) => (
              <Link key={f.id} to={`/film/${f.id}`} className="w-16 shrink-0" title={f.title}>
                <div className="aspect-[2/3] overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
                  {f.poster_path && <img src={`${POSTER}${f.poster_path}`} alt={f.title} className="h-full w-full object-cover" loading="lazy" />}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-murekkep">{f.title}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-2">
        {kulup === null && !agirKapali && (
          <button type="button" onClick={kulubuGoster} className="text-[11px] text-deniz hover:underline">
            <SinemaIkon ad="koltuklar" className="-mt-0.5 mr-1 h-3.5 w-3.5" />Kulüpte bu dosya ne durumda?
          </button>
        )}
        {kulup === 'yukleniyor' && <p className="text-[11px] text-kraft">Kulüp yükleniyor…</p>}
        {Array.isArray(kulup) && kulup.length > 0 && (
          <ul className="mt-1 space-y-1">
            {kulup.map((s) => (
              <li key={s.uid} className="flex items-center gap-2 text-[11px]">
                <span className={`w-24 shrink-0 truncate ${s.ad === 'Sen' ? 'font-semibold text-murekkep' : 'text-murekkep'}`}>{s.ad}</span>
                <Cubuk oran={s.sayi / filmler.length} renk={s.ad === 'Sen' ? 'rgb(var(--gise))' : 'rgb(var(--deniz))'} />
                <span className="w-12 shrink-0 text-right text-kraft">
                  {s.sayi}/{filmler.length}
                </span>
              </li>
            ))}
          </ul>
        )}
        {Array.isArray(kulup) && kulup.length === 0 && <p className="text-[11px] text-kraft">Kulüp bilgisi alınamadı.</p>}
      </div>
    </div>
  )
}
