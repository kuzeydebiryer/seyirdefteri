import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import RafGorunumu from '../components/RafGorunumu.jsx'
import { RAF_BOYU, ayAdi, buAy, rafiKaydet, seciciAta, siradakiSecici, tumSeckileriGetir } from '../utils/rafSeckisi.js'
import { izlediklerimiGetir, kulupArkadaslariniGetir } from '../utils/izlenenler.js'
import { izlenecekEkle } from '../utils/izlenecek.js'
import { yapimAra } from '../utils/odaEkrani.js'

// 📚 Raf Seçkisi sayfası: bu ayın (ya da /raf-seckisi/2026-11 gibi seçilen ayın) rafı + arşiv.
export default function RafSeckisi() {
  const { ay: parametreAy } = useParams()
  const ay = parametreAy || buAy()
  const { kullanici, profil } = useAuth()
  const [seckiler, setSeckiler] = useState(null)
  const [uyeler, setUyeler] = useState([])
  const [izlenenler, setIzlenenler] = useState(new Set())
  const [duzenle, setDuzenle] = useState(false)
  const [eklenenler, setEklenenler] = useState({})
  const [yenile, setYenile] = useState(0)
  const yonetici = profil?.yonetici === true

  useEffect(() => {
    tumSeckileriGetir().then(setSeckiler).catch(() => setSeckiler([]))
  }, [yenile])
  useEffect(() => {
    if (!kullanici) return
    kulupArkadaslariniGetir(kullanici.uid).then(setUyeler).catch(() => {})
    Promise.all([izlediklerimiGetir(kullanici.uid, 'sinema'), izlediklerimiGetir(kullanici.uid, 'dizi')]).then(([a, b]) =>
      setIzlenenler(new Set([...a.map((x) => `sinema_${x}`), ...b.map((x) => `dizi_${x}`)]))
    )
  }, [kullanici])

  if (!kullanici) return null
  const secki = seckiler?.find((s) => s.ay === ay)
  const benimRafim = secki?.secenId === kullanici.uid
  const oneri = seckiler ? siradakiSecici(uyeler, seckiler) : null
  const arsiv = (seckiler || []).filter((s) => s.ay !== ay && s.filmler?.length)

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-baslik text-2xl text-murekkep">📚 Raf Seçkisi</h1>
      <p className="mt-1 text-sm text-kraft">Her ay bir üye rafından 5 yapım seçer ve neden seçtiğini anlatır. Criterion’ın “Closet Picks”inden esinlendi.</p>

      <section className="mt-5 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
        <p className="text-[11px] uppercase tracking-widest text-gise">{ayAdi(ay)}</p>

        {seckiler === null ? (
          <p className="mt-2 text-sm text-kraft">Yükleniyor…</p>
        ) : !secki ? (
          <div className="mt-2">
            <p className="text-sm text-murekkep">Bu ayın raf seçicisi henüz belirlenmedi.</p>
            {yonetici && ay === buAy() && (
              <div className="mt-3">
                <p className="mb-1 text-[11px] text-kraft">Seçiciyi belirle{oneri && <> — sıradaki öneri: <b className="text-murekkep">{oneri.uid === kullanici.uid ? 'Sen' : oneri.ad}</b></>}</p>
                <div className="flex flex-wrap gap-1.5">
                  {uyeler.map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={async () => {
                        await seciciAta(ay, u, kullanici.uid)
                        setYenile((n) => n + 1)
                      }}
                      className={`rounded-full px-3 py-1 text-xs ring-1 ${oneri?.uid === u.uid ? 'bg-gise text-kagit ring-gise' : 'bg-kagit text-murekkep ring-cizgi hover:text-deniz'}`}
                    >
                      {u.uid === kullanici.uid ? 'Sen' : u.ad}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : duzenle || (benimRafim && !secki.filmler?.length) ? (
          <RafDuzenleyici
            secki={secki}
            onKaydet={async (veri) => {
              await rafiKaydet(ay, veri)
              setDuzenle(false)
              setYenile((n) => n + 1)
            }}
            onVazgec={secki.filmler?.length ? () => setDuzenle(false) : null}
          />
        ) : (
          <>
            <div className="mt-2 flex items-center gap-3">
              {secki.secenAvatar ? (
                <img src={secki.secenAvatar} alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-gise" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-kagit font-baslik text-xl text-murekkep ring-2 ring-gise">
                  {secki.secenAdi?.[0]}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-baslik text-xl text-murekkep">{secki.baslik || 'Bu ayın rafı'}</p>
                <p className="text-xs text-kraft">
                  Seçen: <Link to={`/profil/${secki.secenId}`} className="text-deniz hover:underline">{secki.secenAdi}</Link>
                </p>
              </div>
              {(benimRafim || yonetici) && secki.filmler?.length > 0 && (
                <button type="button" onClick={() => setDuzenle(true)} className="ml-auto shrink-0 text-xs text-deniz hover:underline">
                  ✏️ Düzenle
                </button>
              )}
            </div>
            {secki.giris && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-murekkep">{secki.giris}</p>}
            {secki.filmler?.length ? (
              <div className="mt-4">
                <RafGorunumu
                  filmler={secki.filmler}
                  izlenenler={izlenenler}
                  ekleBileseni={(f) => {
                    const k = `${f.tur}_${f.tmdbId}`
                    if (benimRafim || izlenenler.has(k)) return null
                    return (
                      <button
                        type="button"
                        disabled={eklenenler[k]}
                        onClick={async () => {
                          await izlenecekEkle(kullanici, { tur: f.tur, disId: Number(f.tmdbId), baslik: f.baslik, alt: f.yil, posterUrl: f.posterUrl })
                          setEklenenler((e) => ({ ...e, [k]: true }))
                        }}
                        className="mt-1 block text-[11px] text-deniz hover:underline disabled:text-kraft disabled:no-underline"
                      >
                        {eklenenler[k] ? '✓ İzleyeceklerine eklendi' : '＋ İzleyeceklerime ekle'}
                      </button>
                    )
                  }}
                />
              </div>
            ) : (
              <p className="mt-3 text-sm text-kraft">{secki.secenAdi} rafını hazırlıyor…</p>
            )}
          </>
        )}
      </section>

      {arsiv.length > 0 && (
        <section className="mt-8">
          <h2 className="font-baslik text-lg text-murekkep">Geçmiş raflar</h2>
          <div className="mt-3 grid gap-5 sm:grid-cols-2">
            {arsiv.map((s) => (
              <div key={s.ay} className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
                <Link to={`/raf-seckisi/${s.ay}`} className="block hover:text-deniz">
                  <p className="text-[10px] uppercase tracking-widest text-gise">{ayAdi(s.ay)}</p>
                  <p className="mb-2 truncate font-baslik text-base text-murekkep">
                    {s.baslik || 'Raf seçkisi'} <span className="text-xs text-kraft">· {s.secenAdi}</span>
                  </p>
                </Link>
                <RafGorunumu filmler={s.filmler} izlenenler={izlenenler} notlar={false} kucuk />
                <Link to={`/raf-seckisi/${s.ay}`} className="mt-2 inline-block text-[11px] text-deniz hover:underline">
                  Notlarıyla gör →
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
      {parametreAy && (
        <Link to="/raf-seckisi" className="mt-6 inline-block text-xs text-deniz hover:underline">
          ← Bu ayın rafı
        </Link>
      )}
    </div>
  )
}

function RafDuzenleyici({ secki, onKaydet, onVazgec }) {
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
      <p className="text-sm text-murekkep">Bu ayın rafı senin! 5 yapım seç, her birine kısa bir not yaz.</p>
      <input
        value={baslik}
        onChange={(e) => setBaslik(e.target.value)}
        maxLength={80}
        placeholder="Rafının adı (ör. “Kış gecelerine beş film”)"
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
      {filmler.length < RAF_BOYU && (
        <div className="relative mt-2">
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder={`Film ya da dizi ara (${filmler.length}/${RAF_BOYU})`}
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
          disabled={kaydediliyor || filmler.length === 0}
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
        {hata && <span className="text-xs text-muhur">{hata}</span>}
      </div>
    </div>
  )
}
