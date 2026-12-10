import { useEffect, useState } from 'react'
import { RAF_BOYU } from '../utils/rafSeckisi.js'
import { yapimAra } from '../utils/odaEkrani.js'

// v356: Raf Seçkisi (ayda 1, 5 yapım) ve Niş Raflar (sınırsız, 3–10 yapım) ortak düzenleyicisi.
export default function RafDuzenleyici({ secki = {}, onKaydet, onVazgec, enAz = 1, enCok = RAF_BOYU, aciklama, baslikIpucu, baslikZorunlu = false }) {
  const [baslik, setBaslik] = useState(secki.baslik || '')
  const [giris, setGiris] = useState(secki.giris || '')
  const [filmler, setFilmler] = useState(secki.filmler || [])
  const [arama, setArama] = useState('')
  const [sonuclar, setSonuclar] = useState([])
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [hata, setHata] = useState('')

  useEffect(() => {
    if (arama.trim().length < 2) return setSonuclar([])
    const t = setTimeout(() => yapimAra(arama).then((l) => setSonuclar(l.slice(0, 6))), 350)
    return () => clearTimeout(t)
  }, [arama])

  return (
    <div className="mt-2">
      <p className="text-sm text-murekkep">{aciklama || 'Rafından 5 yapım seç, her birine kısa bir not yaz.'}</p>
      <input
        value={baslik}
        onChange={(e) => setBaslik(e.target.value)}
        maxLength={80}
        placeholder={baslikIpucu || 'Rafının adı (ör. “Kış gecelerine beş film”)'}
        className="mt-3 w-full rounded-sm bg-kagit px-2 py-1.5 font-baslik text-base text-murekkep ring-1 ring-cizgi"
      />
      <textarea
        value={giris}
        onChange={(e) => setGiris(e.target.value)}
        maxLength={600}
        rows={3}
        placeholder="Kısa bir giriş: bu seçkiyi neden, hangi ruh hâliyle yaptın?"
        className="mt-2 w-full rounded-sm bg-kagit px-2 py-1.5 text-sm text-murekkep ring-1 ring-cizgi"
      />
      {filmler.length < enCok && (
        <div className="relative mt-2">
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder={`Film ya da dizi ara (${filmler.length}/${enCok})`}
            className="w-full rounded-sm bg-kagit px-2 py-1.5 text-sm text-murekkep ring-1 ring-cizgi"
          />
          {sonuclar.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full rounded-sm bg-kagit shadow-lg ring-1 ring-cizgi">
              {sonuclar.map((s) => (
                <li key={`${s.eserTur}_${s.eserTmdbId}`}>
                  <button
                    type="button"
                    disabled={filmler.some((f) => f.tmdbId === s.eserTmdbId && f.tur === s.eserTur)}
                    onClick={() => {
                      setFilmler((l) => [...l, { tmdbId: s.eserTmdbId, tur: s.eserTur, baslik: s.eserBaslik, yil: s.eserYil, posterUrl: s.eserPosterUrl, not: '' }])
                      setArama('')
                      setSonuclar([])
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1 text-left text-xs text-murekkep hover:bg-kagitKoyu disabled:opacity-40"
                  >
                    <span className="aspect-[2/3] w-7 shrink-0 overflow-hidden rounded-sm bg-kagitKoyu">
                      {s.eserPosterUrl && <img src={s.eserPosterUrl} alt="" className="h-full w-full object-cover" />}
                    </span>
                    {s.eserBaslik} <span className="text-kraft">{s.eserYil}</span>
                    <span className="ml-auto text-[10px] text-kraft">{s.eserTur === 'dizi' ? 'dizi' : 'film'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ol className="mt-3 space-y-2">
        {filmler.map((f, i) => (
          <li key={`${f.tur}_${f.tmdbId}`} className="flex gap-2">
            <span className="aspect-[2/3] w-10 shrink-0 overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
              {f.posterUrl && <img src={f.posterUrl} alt="" className="h-full w-full object-cover" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1">
                <p className="text-xs font-semibold text-murekkep">
                  {i + 1}. {f.baslik} <span className="font-normal text-kraft">{f.yil}</span>
                </p>
                <div className="flex shrink-0 text-[11px]">
                  <button type="button" onClick={() => setFilmler((l) => (i ? [...l.slice(0, i - 1), l[i], l[i - 1], ...l.slice(i + 1)] : l))} className="px-1 text-kraft hover:text-deniz">
                    ▲
                  </button>
                  <button type="button" onClick={() => setFilmler((l) => l.filter((_, j) => j !== i))} className="px-1 text-kraft hover:text-muhur">
                    ✕
                  </button>
                </div>
              </div>
              <textarea
                value={f.not}
                onChange={(e) => setFilmler((l) => l.map((x, j) => (j === i ? { ...x, not: e.target.value } : x)))}
                maxLength={220}
                rows={2}
                placeholder="Neden bu rafta? (kısa not)"
                className="mt-1 w-full rounded-sm bg-kagit px-1.5 py-1 text-[11px] text-murekkep ring-1 ring-cizgi"
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={kaydediliyor || filmler.length < enAz || (baslikZorunlu && !baslik.trim())}
          onClick={async () => {
            setKaydediliyor(true)
            setHata('')
            try {
              await onKaydet({ baslik, giris, filmler })
            } catch (e) {
              setHata(e.message)
            } finally {
              setKaydediliyor(false)
            }
          }}
          className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
        >
          {kaydediliyor ? 'Kaydediliyor…' : 'Rafımı yayınla'}
        </button>
        {onVazgec && (
          <button type="button" onClick={onVazgec} className="text-xs text-kraft hover:underline">
            Vazgeç
          </button>
        )}
        {filmler.length < enAz && <span className="text-[11px] text-kraft">En az {enAz} yapım gerekli</span>}
        {hata && <span className="text-xs text-muhur">{hata}</span>}
      </div>
    </div>
  )
}
