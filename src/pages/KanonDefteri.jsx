import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { kulupUyeleriniGetir } from '../utils/kulupPuanlari.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import { izlediklerimiGetir } from '../utils/izlenenler.js'
import { yapimAra } from '../utils/odaEkrani.js'
import { KANON_BOYU, kanonBelgeId, kanonKaydet, kanonNotlariniGetir, kanonNotuYaz, kulupKanonlariniGetir } from '../utils/kanon.js'
import SinemaIkon from '../components/SinemaIkon.jsx'
import { useFren } from '../utils/fren.js'

// 🎞️ Sinematek (eski adıyla Kanon Defteri; koleksiyon adları 'kanon…' olarak kaldı) — küçük kulüp için "en iyi 100" yerine:
//   • herkesin yıllık 10 filmi + tek cümlelik savunma (yan yana)
//   • ortak kanon (en az iki kişinin seçtiği filmler, sıraya göre ağırlıklı)
//   • birbirinin kanonundan izleme ilerlemesi (yıllık izleme planı)
//   • kanon gecesi notları (başkasının kanonundaki filme tek cümle)
//   • yıllar içindeki değişim (girenler / çıkanlar)
const RENKLER = ['#B8452F', '#3E7C93', '#C9A227', '#6B8E4E', '#8E5B9E', '#C2703D']
const buYil = new Date().getFullYear()

function Afis({ url, baslik, sinif = 'w-10' }) {
  return (
    <div className={`${sinif} aspect-[2/3] shrink-0 overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi`}>
      {url && <img src={url} alt={baslik} className="h-full w-full object-cover" loading="lazy" />}
    </div>
  )
}

export default function KanonDefteri() {
  const frenDurumu = useFren()
  const { id } = useParams()
  const { kullanici, profil } = useAuth()
  const [topluluk, setTopluluk] = useState(null)
  const [uyeler, setUyeler] = useState([])
  const [kanonlar, setKanonlar] = useState([])
  const [notlar, setNotlar] = useState([])
  const [izlenen, setIzlenen] = useState({}) // uid → Set
  const [yil, setYil] = useState(buYil)
  const [yenile, setYenile] = useState(0)
  const [duzenle, setDuzenle] = useState(false)

  useEffect(() => {
    getDoc(doc(db, 'topluluklar', id)).then((s) => setTopluluk(s.exists() ? s.data() : {}))
    kulupUyeleriniGetir(id)
      .then(async (l) => {
        const liste = l.map((u) => ({ uid: u.uid, ad: gorunenAdGetir(u, 'Üye') }))
        setUyeler(liste)
        if (frenDurumu.agirKapali) return
        const ciftler = await Promise.all(liste.map(async (u) => [u.uid, new Set(await izlediklerimiGetir(u.uid, 'sinema').catch(() => []))]))
        setIzlenen(Object.fromEntries(ciftler))
      })
      .catch(() => setUyeler([]))
  }, [id])

  useEffect(() => {
    kulupKanonlariniGetir(id).then(setKanonlar).catch(() => setKanonlar([]))
    kanonNotlariniGetir(id, yil).then(setNotlar).catch(() => setNotlar([]))
  }, [id, yil, yenile])

  const renk = (uid) => RENKLER[Math.max(0, uyeler.findIndex((u) => u.uid === uid)) % RENKLER.length]
  const adi = (uid) => (uid === kullanici?.uid ? 'Sen' : uyeler.find((u) => u.uid === uid)?.ad || 'Üye')
  const yillar = useMemo(() => [...new Set([buYil, ...kanonlar.map((k) => k.yil)])].sort((a, b) => b - a), [kanonlar])
  const buYilinKi = kanonlar.filter((k) => k.yil === yil && k.filmler?.length)
  const benimki = kanonlar.find((k) => k.yil === yil && k.kullaniciId === kullanici?.uid)
  const oncekiYil = (uid) => kanonlar.filter((k) => k.kullaniciId === uid && k.yil < yil).sort((a, b) => b.yil - a.yil)[0]

  // Ortak kanon: ≥2 kişinin seçtiği filmler; puan = Σ (11 − sıra)
  const ortak = useMemo(() => {
    const m = new Map()
    buYilinKi.forEach((k) =>
      k.filmler.forEach((f, i) => {
        const e = m.get(f.tmdbId) || { ...f, secenler: [], puan: 0 }
        e.secenler.push(k.kullaniciId)
        e.puan += KANON_BOYU + 1 - (i + 1)
        m.set(f.tmdbId, e)
      })
    )
    return [...m.values()].filter((e) => e.secenler.length >= 2).sort((a, b) => b.secenler.length - a.secenler.length || b.puan - a.puan)
  }, [buYilinKi])

  if (!kullanici) return null
  const uyeMi = uyeler.some((u) => u.uid === kullanici.uid)

  return (
    <div className="mx-auto max-w-6xl">
      <Link to={`/topluluk/${id}`} className="text-xs text-deniz hover:underline">
        ← {topluluk?.ad || 'Kulüp'}
      </Link>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="projektor" className="h-7 w-7 text-gise" /> Sinematek</h1>
          <p className="text-sm text-kraft">Her yıl herkes kendi “Final Kurgu”sunu seçer: 10 film, her birine tek cümlelik savunma. Kesişenler kulübün Ortak Sinemateği olur.</p>
        </div>
        <div className="flex gap-1">
          {yillar.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => {
                setYil(y)
                setDuzenle(false)
              }}
              className={`rounded-sm px-3 py-1 text-xs ${y === yil ? 'bg-gise text-kagit' : 'bg-kagitKoyu text-kraft ring-1 ring-cizgi'}`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {uyeMi && (
        <div className="mt-4">
          {duzenle || (!benimki?.filmler?.length && yil === buYil) ? (
            <KanonDuzenleyici
              ilk={benimki?.filmler || []}
              yil={yil}
              onKaydet={async (filmler) => {
                await kanonKaydet(id, yil, kullanici.uid, gorunenAdGetir(profil, kullanici.displayName), filmler)
                setDuzenle(false)
                setYenile((n) => n + 1)
              }}
              onVazgec={benimki?.filmler?.length ? () => setDuzenle(false) : null}
            />
          ) : (
            <button type="button" onClick={() => setDuzenle(true)} className="rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit">
              <SinemaIkon ad="kalem" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />{benimki?.filmler?.length ? `${yil} Final Kurgumu düzenle` : `${yil} Final Kurgumu oluştur`}
            </button>
          )}
        </div>
      )}

      {/* Ortak kanon */}
      <section className="mt-6">
        <h2 className="flex items-center gap-2 font-baslik text-lg text-murekkep"><SinemaIkon ad="kesisim" className="h-5 w-5 text-gise" /> Ortak Sinematek {yil}</h2>
        {ortak.length === 0 ? (
          <p className="mt-1 text-xs text-kraft">
            {buYilinKi.length < 2 ? 'En az iki kişi Final Kurgusunu girince kesişimler burada görünecek.' : 'Bu yıl listeleriniz hiç kesişmedi — ne kadar farklısınız!'}
          </p>
        ) : (
          <div className="mt-2 flex gap-3 overflow-x-auto pb-2">
            {ortak.map((f) => (
              <Link key={f.tmdbId} to={`/film/${f.tmdbId}`} className="w-24 shrink-0">
                <Afis url={f.posterUrl} baslik={f.baslik} sinif="w-24" />
                <p className="mt-1 truncate text-xs text-murekkep">{f.baslik}</p>
                <div className="mt-0.5 flex gap-0.5">
                  {f.secenler.map((uid) => (
                    <span key={uid} className="h-2 w-2 rounded-full" style={{ background: renk(uid) }} title={adi(uid)} />
                  ))}
                  <span className="ml-1 text-[10px] text-kraft">{f.secenler.length} kişi</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Birbirinin kanonundan izleme ilerlemesi */}
      {buYilinKi.length > 0 && Object.keys(izlenen).length > 0 && (
        <section className="mt-6">
          <h2 className="flex items-center gap-2 font-baslik text-lg text-murekkep"><SinemaIkon ad="secim" className="h-5 w-5 text-gise" /> Birbirinizin Final Kurgusundan</h2>
          <p className="text-[11px] text-kraft">Satırdaki kişi, sütundaki kişinin Final Kurgusundan kaç filmi izledi.</p>
          <div className="mt-2 overflow-x-auto">
            <table className="text-xs">
              <thead>
                <tr>
                  <th className="pr-3 text-left font-normal text-kraft">izleyen ↓ / Final Kurgu →</th>
                  {buYilinKi.map((k) => (
                    <th key={k.id} className="px-2 text-left font-semibold" style={{ color: renk(k.kullaniciId) }}>
                      {adi(k.kullaniciId)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {uyeler.map((u) => (
                  <tr key={u.uid} className={u.uid === kullanici.uid ? 'font-semibold' : ''}>
                    <td className="py-1 pr-3 text-murekkep">{adi(u.uid)}</td>
                    {buYilinKi.map((k) => {
                      if (k.kullaniciId === u.uid) return <td key={k.id} className="px-2 text-kraft">—</td>
                      const n = k.filmler.filter((f) => izlenen[u.uid]?.has(String(f.tmdbId))).length
                      return (
                        <td key={k.id} className="px-2">
                          <div className="flex items-center gap-1.5">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-cizgi/60">
                              <div className="h-full rounded-full" style={{ width: `${(n / k.filmler.length) * 100}%`, background: renk(k.kullaniciId) }} />
                            </div>
                            <span className="text-kraft">
                              {n}/{k.filmler.length}
                            </span>
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Kanonlar yan yana */}
      <section className="mt-6">
        <h2 className="flex items-center gap-2 font-baslik text-lg text-murekkep"><SinemaIkon ad="makas" className="h-5 w-5 text-gise" /> Final Kurgular {yil}</h2>
        {buYilinKi.length === 0 ? (
          <p className="mt-1 text-xs text-kraft">Bu yıl için henüz Final Kurgu girilmedi.</p>
        ) : (
          <div className="mt-2 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {buYilinKi.map((k) => (
              <KanonSutunu
                key={k.id}
                kanon={k}
                renk={renk(k.kullaniciId)}
                sahipAdi={adi(k.kullaniciId)}
                onceki={oncekiYil(k.kullaniciId)}
                benimUid={kullanici.uid}
                benimIzlediklerim={izlenen[kullanici.uid]}
                notlar={notlar.filter((n) => n.kanonId === k.id)}
                uyeMi={uyeMi}
                onNot={async (tmdbId, metin) => {
                  await kanonNotuYaz(id, yil, k.id, tmdbId, kullanici.uid, gorunenAdGetir(profil, kullanici.displayName), metin)
                  setYenile((n) => n + 1)
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function KanonSutunu({ kanon, renk, sahipAdi, onceki, benimUid, benimIzlediklerim, notlar, uyeMi, onNot }) {
  const [notAcik, setNotAcik] = useState(null)
  const [taslak, setTaslak] = useState('')
  const benim = kanon.kullaniciId === benimUid
  const oncekiIdler = new Set((onceki?.filmler || []).map((f) => f.tmdbId))
  const buIdler = new Set(kanon.filmler.map((f) => f.tmdbId))
  const cikanlar = onceki ? onceki.filmler.filter((f) => !buIdler.has(f.tmdbId)) : []

  return (
    <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi" style={{ borderTop: `3px solid ${renk}` }}>
      <p className="font-baslik text-base" style={{ color: renk }}>
        {sahipAdi}
        <span className="ml-1 text-[11px] font-normal text-kraft">{benim ? '· senin Final Kurgun' : `· ${kanon.filmler.filter((f) => benimIzlediklerim?.has(String(f.tmdbId))).length}/${kanon.filmler.length} izledin`}</span>
      </p>
      <ol className="mt-2 space-y-2">
        {kanon.filmler.map((f, i) => {
          const yeni = onceki && !oncekiIdler.has(f.tmdbId)
          const izledim = benimIzlediklerim?.has(String(f.tmdbId))
          const filmNotlari = notlar.filter((n) => n.tmdbId === f.tmdbId)
          const benimNotum = filmNotlari.find((n) => n.yazarId === benimUid)
          return (
            <li key={f.tmdbId} className="flex gap-2">
              <span className="w-4 shrink-0 pt-0.5 text-right text-xs font-bold text-kraft">{i + 1}</span>
              <Link to={`/film/${f.tmdbId}`}>
                <Afis url={f.posterUrl} baslik={f.baslik} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/film/${f.tmdbId}`} className="text-xs font-semibold text-murekkep hover:text-deniz">
                  {f.baslik} {f.yil && <span className="font-normal text-kraft">({f.yil})</span>}
                </Link>
                {yeni && <span className="ml-1 rounded-sm bg-gise/20 px-1 text-[9px] text-murekkep">YENİ</span>}
                {!benim && izledim && <span className="ml-1 text-[10px] text-gise">✓</span>}
                {f.savunma && <p className="mt-0.5 text-[11px] italic leading-snug text-murekkep/90">“{f.savunma}”</p>}
                {filmNotlari.map((n) => (
                  <p key={n.id} className="mt-0.5 text-[10px] leading-snug text-kraft">
                    <b className="text-murekkep">{n.yazarId === benimUid ? 'Sen' : n.yazarAdi}:</b> {n.not}
                  </p>
                ))}
                {!benim && uyeMi && izledim && (
                  notAcik === f.tmdbId ? (
                    <form
                      className="mt-1 flex gap-1"
                      onSubmit={async (e) => {
                        e.preventDefault()
                        await onNot(f.tmdbId, taslak)
                        setNotAcik(null)
                      }}
                    >
                      <input
                        value={taslak}
                        onChange={(e) => setTaslak(e.target.value)}
                        maxLength={280}
                        autoFocus
                        placeholder="Tek cümlelik notun (boş bırakırsan silinir)"
                        className="min-w-0 flex-1 rounded-sm bg-kagit px-1.5 py-0.5 text-[11px] text-murekkep ring-1 ring-cizgi"
                      />
                      <button className="rounded-sm bg-gise px-2 text-[10px] text-kagit">Kaydet</button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTaslak(benimNotum?.not || '')
                        setNotAcik(f.tmdbId)
                      }}
                      className="mt-0.5 block text-[10px] text-deniz hover:underline"
                    >
                      <SinemaIkon ad="kalem" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />{benimNotum ? 'notunu düzenle' : 'not bırak'}
                    </button>
                  )
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {cikanlar.length > 0 && (
        <p className="mt-2 border-t border-cizgi pt-1.5 text-[10px] text-kraft">
          {onceki.yil} kurgusundan çıkanlar: {cikanlar.map((f) => f.baslik).join(', ')}
        </p>
      )}
    </div>
  )
}

function KanonDuzenleyici({ ilk, yil, onKaydet, onVazgec }) {
  const [filmler, setFilmler] = useState(ilk)
  const [arama, setArama] = useState('')
  const [sonuclar, setSonuclar] = useState([])
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [hata, setHata] = useState('')

  useEffect(() => {
    if (arama.trim().length < 2) return setSonuclar([])
    const t = setTimeout(() => yapimAra(arama).then((l) => setSonuclar(l.filter((x) => x.eserTur === 'sinema').slice(0, 6))), 350)
    return () => clearTimeout(t)
  }, [arama])

  const tasi = (i, yon) =>
    setFilmler((l) => {
      const y = [...l]
      const j = i + yon
      if (j < 0 || j >= y.length) return l
      ;[y[i], y[j]] = [y[j], y[i]]
      return y
    })

  return (
    <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <p className="font-baslik text-base text-murekkep">✂️ {yil} Final Kurgum</p>
      <p className="text-[11px] text-kraft">En çok {KANON_BOYU} film. Sırala, her biri için tek cümlelik savunmanı yaz.</p>

      {filmler.length < KANON_BOYU && (
        <div className="relative mt-2">
          <input
            value={arama}
            onChange={(e) => setArama(e.target.value)}
            placeholder="Film ara ve ekle…"
            className="w-full rounded-sm bg-kagit px-2 py-1.5 text-sm text-murekkep ring-1 ring-cizgi"
          />
          {sonuclar.length > 0 && (
            <ul className="absolute z-10 mt-1 w-full rounded-sm bg-kagit shadow-lg ring-1 ring-cizgi">
              {sonuclar.map((s) => (
                <li key={s.eserTmdbId}>
                  <button
                    type="button"
                    disabled={filmler.some((f) => f.tmdbId === s.eserTmdbId)}
                    onClick={() => {
                      setFilmler((l) => [...l, { tmdbId: s.eserTmdbId, baslik: s.eserBaslik, yil: s.eserYil, posterUrl: s.eserPosterUrl, savunma: '' }])
                      setArama('')
                      setSonuclar([])
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1 text-left text-xs text-murekkep hover:bg-kagitKoyu disabled:opacity-40"
                  >
                    <Afis url={s.eserPosterUrl} baslik={s.eserBaslik} sinif="w-7" />
                    {s.eserBaslik} <span className="text-kraft">{s.eserYil}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ol className="mt-3 space-y-2">
        {filmler.map((f, i) => (
          <li key={f.tmdbId} className="flex gap-2">
            <span className="w-5 shrink-0 pt-1 text-right text-sm font-bold text-gise">{i + 1}</span>
            <Afis url={f.posterUrl} baslik={f.baslik} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1">
                <p className="text-xs font-semibold text-murekkep">
                  {f.baslik} <span className="font-normal text-kraft">{f.yil}</span>
                </p>
                <div className="flex shrink-0 gap-0.5 text-[11px]">
                  <button type="button" onClick={() => tasi(i, -1)} className="px-1 text-kraft hover:text-deniz" title="Yukarı">
                    ▲
                  </button>
                  <button type="button" onClick={() => tasi(i, 1)} className="px-1 text-kraft hover:text-deniz" title="Aşağı">
                    ▼
                  </button>
                  <button type="button" onClick={() => setFilmler((l) => l.filter((_, j) => j !== i))} className="px-1 text-kraft hover:text-muhur" title="Çıkar">
                    ✕
                  </button>
                </div>
              </div>
              <input
                value={f.savunma}
                onChange={(e) => setFilmler((l) => l.map((x, j) => (j === i ? { ...x, savunma: e.target.value } : x)))}
                maxLength={240}
                placeholder="Neden bu film? (tek cümle)"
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
              await onKaydet(filmler)
            } catch (e) {
              setHata(e.message)
            } finally {
              setKaydediliyor(false)
            }
          }}
          className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
        >
          {kaydediliyor ? 'Kaydediliyor…' : `Final Kurgumu kaydet (${filmler.length}/${KANON_BOYU})`}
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
