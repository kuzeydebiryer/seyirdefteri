import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { izlediklerimiGetir, izleyeceklerimiGetir, kulupArkadaslariniGetir } from '../utils/izlenenler.js'
import SinemaIkon, { SimgeliMetin } from '../components/SinemaIkon.jsx'
import { useFren } from '../utils/fren.js'

// 🍿 Birlikte Ne İzlesek? — seçilen üyelerin "izleyeceklerim" listelerinin kesişimi.
// Sıralama: kaç kişinin listesinde olduğu (çoktan aza) → seçilenlerden kimsenin izlemediği önce.
// "Biri izlemiş" olanlar ayrıca gösterilir (o kişi tekrar izlemeye razıysa).
// Okuma maliyeti: seçilen her üyenin izlenecek + izleme kayıtları, 6 saat önbellekli.

export default function BirlikteIzle() {
  const { agirKapali } = useFren()
  const { kullanici } = useAuth()
  const [uyeler, setUyeler] = useState(null)
  const [secili, setSecili] = useState(new Set())
  const [tur, setTur] = useState('sinema')
  const [veri, setVeri] = useState({}) // uid → { plan: [...], izlenen: Set }
  const [yukleniyor, setYukleniyor] = useState(false)
  const [izleyenleriGoster, setIzleyenleriGoster] = useState(false)

  useEffect(() => {
    if (!kullanici) return
    kulupArkadaslariniGetir(kullanici.uid)
      .then((l) => {
        const sirali = [...l].sort((a, b) => (a.uid === kullanici.uid ? -1 : b.uid === kullanici.uid ? 1 : a.ad.localeCompare(b.ad, 'tr')))
        setUyeler(sirali)
        setSecili(new Set(sirali.map((u) => u.uid))) // varsayılan: tüm kulüp
      })
      .catch(() => setUyeler([]))
  }, [kullanici])

  useEffect(() => {
    if (secili.size === 0) return
    let iptal = false
    setYukleniyor(true)
    Promise.all(
      [...secili].map(async (uid) => {
        const [plan, izlenen] = await Promise.all([izleyeceklerimiGetir(uid, tur), izlediklerimiGetir(uid, tur)])
        return [uid, { plan, izlenen: new Set(izlenen) }]
      })
    )
      .then((ciftler) => !iptal && setVeri(Object.fromEntries(ciftler)))
      .finally(() => !iptal && setYukleniyor(false))
    return () => {
      iptal = true
    }
  }, [secili, tur])

  const ad = (uid) => (uid === kullanici?.uid ? 'Sen' : uyeler?.find((u) => u.uid === uid)?.ad || 'Üye')

  const { kimseIzlemedi, biriIzledi } = useMemo(() => {
    const harita = new Map()
    for (const uid of secili) {
      const v = veri[uid]
      if (!v) continue
      v.plan.forEach((e) => {
        const m = harita.get(e.disId) || { ...e, isteyenler: [] }
        if (!m.posterUrl && e.posterUrl) m.posterUrl = e.posterUrl
        m.isteyenler.push(uid)
        harita.set(e.disId, m)
      })
    }
    const liste = [...harita.values()].map((e) => ({
      ...e,
      izleyenler: [...secili].filter((uid) => veri[uid]?.izlenen.has(e.disId)),
    }))
    const esik = secili.size >= 2 ? 2 : 1
    const uygun = liste.filter((e) => e.isteyenler.length >= esik).sort((a, b) => b.isteyenler.length - a.isteyenler.length || a.baslik.localeCompare(b.baslik, 'tr'))
    return { kimseIzlemedi: uygun.filter((e) => e.izleyenler.length === 0), biriIzledi: uygun.filter((e) => e.izleyenler.length > 0) }
  }, [veri, secili])

  function degistir(uid) {
    setSecili((s) => {
      const y = new Set(s)
      if (y.has(uid)) y.delete(uid)
      else y.add(uid)
      return y
    })
  }

  const Kart = ({ e }) => (
    <Link to={`/${tur === 'dizi' ? 'dizi' : 'film'}/${e.disId}`} className="block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
        {e.posterUrl && <img src={e.posterUrl.replace('/w342/', '/w185/').replace('/w500/', '/w185/')} alt={e.baslik} className="h-full w-full object-cover" loading="lazy" />}
        <span className="absolute left-1 top-1 rounded-full bg-gise px-1.5 text-[10px] font-bold text-kagit shadow">
          {e.isteyenler.length}/{secili.size}
        </span>
      </div>
      <p className="mt-1 truncate text-xs text-murekkep"><SimgeliMetin metin={e.baslik} /></p>
      <p className="truncate text-[10px] text-kraft">{e.isteyenler.map(ad).join(', ')}</p>
      {e.izleyenler.length > 0 && <p className="truncate text-[10px] text-muhur">✓ {e.izleyenler.map(ad).join(', ')} izledi</p>}
    </Link>
  )

  if (agirKapali)
    return (
      <p className="mx-auto max-w-md py-16 text-center text-sm text-kraft">
        Site bugün okuma tasarrufu modunda; bu sayfa çok veri okuduğu için geçici olarak kapalı. Yarın (ya da fren kalkınca) yeniden açılır.
      </p>
    )
  if (!kullanici) return null
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="koltuklar" className="h-7 w-7 text-gise" /> Birlikte Ne İzlesek?</h1>
      <p className="mt-1 text-sm text-kraft">
        Seçtiğin kişilerin "İzleyeceklerim" listelerinde ortak olan ve hiçbirinizin henüz izlemediği yapımlar. Kulüp toplantısına ya da ikili seyre film
        seçmek için.
      </p>

      <div className="mt-4 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {[
            { id: 'sinema', ad: '🎬 Film' },
            { id: 'dizi', ad: '📺 Dizi' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTur(t.id)}
              className={`rounded-sm px-3 py-1 text-xs ${tur === t.id ? 'bg-deniz text-kagit' : 'bg-kagit text-kraft ring-1 ring-cizgi'}`}
            >
              <SimgeliMetin metin={t.ad} />
            </button>
          ))}
        </div>
        <p className="mb-1 text-[11px] text-kraft">Kimler izleyecek?</p>
        {uyeler === null ? (
          <p className="text-xs text-kraft">Kulüp yükleniyor…</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {uyeler.map((u) => (
              <button
                key={u.uid}
                type="button"
                onClick={() => degistir(u.uid)}
                className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-xs ring-1 ${
                  secili.has(u.uid) ? 'bg-gise text-kagit ring-gise' : 'bg-kagit text-kraft ring-cizgi'
                }`}
              >
                {u.avatarUrl ? (
                  <img src={u.avatarUrl} alt="" className="h-5 w-5 rounded-full object-cover" />
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-kagitKoyu text-[10px] text-murekkep">{u.ad[0]}</span>
                )}
                {u.uid === kullanici.uid ? 'Sen' : u.ad}
              </button>
            ))}
          </div>
        )}
      </div>

      {secili.size === 0 ? (
        <p className="mt-4 text-sm text-kraft">En az bir kişi seç.</p>
      ) : yukleniyor ? (
        <p className="mt-4 text-sm text-kraft">Listeler karşılaştırılıyor…</p>
      ) : (
        <>
          <h2 className="mt-5 font-baslik text-lg text-murekkep">
            {secili.size >= 2 ? 'Ortak listeniz' : 'İzleyeceklerin'} <span className="text-sm text-kraft">({kimseIzlemedi.length})</span>
          </h2>
          {kimseIzlemedi.length === 0 ? (
            <p className="mt-1 text-sm text-kraft">
              {secili.size >= 2
                ? 'Seçtiğiniz kişilerin listelerinde ortak, kimsenin izlemediği bir yapım yok. Daha az kişi seçmeyi ya da listelere ekleme yapmayı deneyin.'
                : 'Listende henüz bir şey yok.'}
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
              {kimseIzlemedi.map((e) => (
                <Kart key={e.disId} e={e} />
              ))}
            </div>
          )}

          {biriIzledi.length > 0 && (
            <div className="mt-5">
              <button type="button" onClick={() => setIzleyenleriGoster((g) => !g)} className="text-xs text-deniz hover:underline">
                {izleyenleriGoster ? '▴' : '▾'} İçinizden birinin daha önce izlediği ortak yapımlar ({biriIzledi.length})
              </button>
              {izleyenleriGoster && (
                <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
                  {biriIzledi.map((e) => (
                    <Kart key={e.disId} e={e} />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
