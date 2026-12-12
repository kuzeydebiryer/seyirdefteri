import { useEffect, useState } from 'react'
import { RAF_BOYU } from '../utils/rafSeckisi.js'
import { yapimAra } from '../utils/odaEkrani.js'
import { kapakUrl, yazarlar } from '../utils/yeniCikanKitaplar.js'
import { kitapAraBirlesik, secilenKitabiKaydet } from '../utils/kitapAramaBirlesik.js'

// v356: Raf Seçkisi (ayda 1, 5 yapım) ve Niş Raflar (sınırsız, 3–10 yapım) ortak düzenleyicisi.
// v358.5: kitapDestegi → aramada "Film/Dizi | Kitap" seçimi (yalnızca Niş Raflar'da açık)
export default function RafDuzenleyici({ secki = {}, onKaydet, onVazgec, enAz = 1, enCok = RAF_BOYU, aciklama, baslikIpucu, baslikZorunlu = false, kitapDestegi = false }) {
  const [baslik, setBaslik] = useState(secki.baslik || '')
  const [giris, setGiris] = useState(secki.giris || '')
  const [filmler, setFilmler] = useState(secki.filmler || [])
  const [arama, setArama] = useState('')
  const [sonuclar, setSonuclar] = useState([])
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [hata, setHata] = useState('')
  const [mod, setMod] = useState(secki.filmler?.[0]?.tur === 'kitap' ? 'kitap' : 'yapim') // 'yapim' | 'kitap'
  const [kitapEkleniyor, setKitapEkleniyor] = useState(null)

  useEffect(() => {
    if (arama.trim().length < 2) return setSonuclar([])
    const t = setTimeout(() => {
      if (mod === 'kitap') {
        kitapAraBirlesik(arama, { googleSayisi: 6, icSayisi: 6 })
          .then((l) =>
            setSonuclar(
              l.slice(0, 6).map((item) => ({
                eserTur: 'kitap',
                eserTmdbId: item.id,
                eserBaslik: item.volumeInfo?.title || '',
                eserYil: (item.volumeInfo?.publishedDate || '').slice(0, 4),
                eserPosterUrl: kapakUrl(item),
                yazar: yazarlar(item),
                item,
              }))
            )
          )
          .catch(() => setSonuclar([]))
      } else {
        yapimAra(arama).then((l) => setSonuclar(l.slice(0, 6)))
      }
    }, 350)
    return () => clearTimeout(t)
  }, [arama, mod])

  async function sonucSec(s) {
    if (s.eserTur !== 'kitap') {
      setFilmler((l) => [...l, { tmdbId: s.eserTmdbId, tur: s.eserTur, baslik: s.eserBaslik, yil: s.eserYil, posterUrl: s.eserPosterUrl, not: '' }])
    } else {
      // Kitap: önce sitenin kataloğuna (ISBN tekilleştirmesiyle) kaydedilir, raf o kimliği tutar
      setKitapEkleniyor(s.eserTmdbId)
      try {
        const kayit = await secilenKitabiKaydet(s.item)
        setFilmler((l) =>
          l.some((f) => f.tur === 'kitap' && f.tmdbId === kayit.id)
            ? l
            : [...l, { tmdbId: kayit.id, tur: 'kitap', baslik: kayit.baslik || s.eserBaslik, yazar: kayit.yazar || s.yazar, yil: s.eserYil, posterUrl: kayit.posterUrl || s.eserPosterUrl, not: '' }]
        )
      } catch (e) {
        setHata(`Kitap eklenemedi: ${e.message}`)
      } finally {
        setKitapEkleniyor(null)
      }
    }
    setArama('')
    setSonuclar([])
  }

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
          {kitapDestegi && (
            <div className="mb-1 flex gap-1">
              {[
                ['yapim', '🎬 Film / Dizi'],
                ['kitap', '📖 Kitap'],
              ].map(([k, ad]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setMod(k)
                    setSonuclar([])
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] ring-1 ${mod === k ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagit text-kraft ring-cizgi'}`}
                >
                  {ad}
                </button>
              ))}
            </div>
          )}
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder={`${mod === 'kitap' ? 'Kitap ara' : 'Film ya da dizi ara'} (${filmler.length}/${enCok})`}
            className="w-full rounded-sm bg-kagit px-2 py-1.5 text-sm text-murekkep ring-1 ring-cizgi"
          />
          {sonuclar.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full rounded-sm bg-kagit shadow-lg ring-1 ring-cizgi">
              {sonuclar.map((s) => (
                <li key={`${s.eserTur}_${s.eserTmdbId}`}>
                  <button
                    type="button"
                    disabled={kitapEkleniyor !== null || filmler.some((f) => f.tmdbId === s.eserTmdbId && f.tur === s.eserTur)}
                    onClick={() => sonucSec(s)}
                    className="flex w-full items-center gap-2 px-2 py-1 text-left text-xs text-murekkep hover:bg-kagitKoyu disabled:opacity-40"
                  >
                    <span className="aspect-[2/3] w-7 shrink-0 overflow-hidden rounded-sm bg-kagitKoyu">
                      {s.eserPosterUrl && <img src={s.eserPosterUrl} alt="" className="h-full w-full object-cover" />}
                    </span>
                    {s.eserBaslik} <span className="text-kraft">{s.eserYil}</span>
                    <span className="ml-auto truncate text-[10px] text-kraft">
                      {kitapEkleniyor === s.eserTmdbId ? 'ekleniyor…' : s.eserTur === 'kitap' ? s.yazar || 'kitap' : s.eserTur === 'dizi' ? 'dizi' : 'film'}
                    </span>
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
                  {i + 1}. {f.baslik} <span className="font-normal text-kraft">{f.tur === 'kitap' ? f.yazar || f.yil : f.yil}</span>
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
        {filmler.length < enAz && <span className="text-[11px] text-kraft">En az {enAz} {kitapDestegi ? 'eser' : 'yapım'} gerekli</span>}
        {hata && <span className="text-xs text-muhur">{hata}</span>}
      </div>
    </div>
  )
}
