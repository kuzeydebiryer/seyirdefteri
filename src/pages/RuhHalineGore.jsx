import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { KIMLER, ODAKLAR, RUHLAR, TEMPOLAR, YUKLER, etiketBilgi, istegiCoz, ruhHaliOzeti, uyumPuani } from '../data/ruhHali.js'
import { tumRuhHalleriniGetir } from '../utils/ruhHali.js'
import { izlediklerimiGetir, izleyeceklerimiGetir } from '../utils/izlenenler.js'
import SinemaIkon from '../components/SinemaIkon.jsx'
import { useFren } from '../utils/fren.js'

// 🎭 "Bu akşam ne izlesem?" — ruh hâli etiketleriyle arama.
// Yaz ya da seç: "hafif ve umut veren bir şey, eşimle" → etiketlere çevrilir, topluluğun etiketlediği
// yapımlar uyum puanına göre sıralanır. Varsayılan: izlemediklerin; istersen yalnızca izleyeceklerin.
const ORNEKLER = ['Bu akşam hafif ve umut veren bir şey', 'Yorgunum, güldüren bir şey', 'Düşündüren ama karanlık olmasın', 'Arkadaşlarla gerilimli bir film', 'Aileyle iç ısıtan bir şey']
const BOS = { ruhlar: [], kacin: [], tempo: null, odak: null, yuk: null, kimle: null }

export default function RuhHalineGore() {
  const { agirKapali } = useFren()
  const { kullanici } = useAuth()
  const [metin, setMetin] = useState('')
  const [istek, setIstek] = useState(BOS)
  const [tum, setTum] = useState(null)
  const [izlenen, setIzlenen] = useState(new Set())
  const [plan, setPlan] = useState(new Set())
  const [filtre, setFiltre] = useState('izlemediklerim') // 'izlemediklerim' | 'izleyeceklerim' | 'hepsi'
  const [tur, setTur] = useState('hepsi')

  useEffect(() => {
    tumRuhHalleriniGetir().then(setTum).catch(() => setTum([]))
    if (kullanici) {
      Promise.all([izlediklerimiGetir(kullanici.uid, 'sinema'), izlediklerimiGetir(kullanici.uid, 'dizi')]).then(([a, b]) =>
        setIzlenen(new Set([...a.map((x) => `sinema_${x}`), ...b.map((x) => `dizi_${x}`)]))
      )
      Promise.all([izleyeceklerimiGetir(kullanici.uid, 'sinema'), izleyeceklerimiGetir(kullanici.uid, 'dizi')]).then(([a, b]) =>
        setPlan(new Set([...a.map((x) => `sinema_${x.disId}`), ...b.map((x) => `dizi_${x.disId}`)]))
      )
    }
  }, [kullanici])

  function yaziyla(t) {
    setMetin(t)
    setIstek(istegiCoz(t))
  }
  const degistir = (alan, key, cok = false) =>
    setIstek((i) => {
      if (!cok) return { ...i, [alan]: i[alan] === key ? null : key }
      const v = i[alan].includes(key) ? i[alan].filter((x) => x !== key) : [...i[alan], key]
      return { ...i, [alan]: v, kacin: alan === 'ruhlar' ? i.kacin.filter((x) => x !== key) : i.kacin }
    })
  const istekVar = istek.ruhlar.length || istek.tempo || istek.odak || istek.yuk || istek.kimle

  const sonuclar = useMemo(() => {
    if (!tum || !istekVar) return []
    const gruplar = new Map()
    tum.forEach((b) => {
      const k = `${b.tur}_${b.disId}`
      if (!gruplar.has(k)) gruplar.set(k, [])
      gruplar.get(k).push(b)
    })
    return [...gruplar.entries()]
      .filter(([k, g]) => (tur === 'hepsi' || g[0].tur === tur) && (filtre === 'hepsi' || (filtre === 'izlemediklerim' ? !izlenen.has(k) : plan.has(k))))
      .map(([k, g]) => {
        const ozet = ruhHaliOzeti(g)
        return { k, b: g[0], ozet, ...uyumPuani(ozet, istek) }
      })
      .filter((x) => x.puan > 0.15)
      .sort((a, b) => b.puan - a.puan || b.ozet.kisi - a.ozet.kisi)
      .slice(0, 30)
  }, [tum, istek, istekVar, filtre, tur, izlenen, plan])

  const Cip = ({ secili, onClick, children, kacin }) => (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs ring-1 ${kacin ? 'bg-muhur/15 text-muhur ring-muhur/40 line-through' : secili ? 'bg-gise text-kagit ring-gise' : 'bg-kagit text-murekkep ring-cizgi hover:text-deniz'}`}
    >
      {children}
    </button>
  )

  if (agirKapali)
    return (
      <p className="mx-auto max-w-md py-16 text-center text-sm text-kraft">
        Site bugün okuma tasarrufu modunda; bu sayfa çok veri okuduğu için geçici olarak kapalı. Yarın (ya da fren kalkınca) yeniden açılır.
      </p>
    )
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="secim" className="h-7 w-7 text-gise" /> Bu akşam ne izlesem?</h1>
      <p className="mt-1 text-sm text-kraft">Ruh hâlini yaz ya da seç; topluluğun etiketlerine göre en uygun yapımları sıralayalım.</p>

      <input
        value={metin}
        onChange={(e) => yaziyla(e.target.value)}
        placeholder="ör. Bu akşam hafif ve umut veren bir şey, eşimle izleyeceğiz"
        className="mt-3 w-full rounded-sm bg-kagit px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
      />
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {ORNEKLER.map((o) => (
          <button key={o} type="button" onClick={() => yaziyla(o)} className="text-[11px] text-deniz hover:underline">
            “{o}”
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-2 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
        <div className="flex flex-wrap gap-1">
          {RUHLAR.map((r) => (
            <Cip key={r.key} secili={istek.ruhlar.includes(r.key)} kacin={istek.kacin.includes(r.key)} onClick={() => degistir('ruhlar', r.key, true)}>
              {r.ikon} {r.ad}
            </Cip>
          ))}
        </div>
        {[
          ['tempo', TEMPOLAR],
          ['odak', ODAKLAR],
          ['yuk', YUKLER],
          ['kimle', KIMLER],
        ].map(([alan, liste]) => (
          <div key={alan} className="flex flex-wrap gap-1">
            {liste.map((x) => (
              <Cip key={x.key} secili={istek[alan] === x.key} onClick={() => degistir(alan, x.key)}>
                {x.ikon} {x.ad}
              </Cip>
            ))}
          </div>
        ))}
        {istek.kacin.length > 0 && <p className="text-[11px] text-muhur">Kaçınılacak: {istek.kacin.map((k) => etiketBilgi(k).ad).join(', ')}</p>}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-cizgi pt-2 text-[11px]">
          {[
            ['izlemediklerim', 'İzlemediklerim'],
            ['izleyeceklerim', 'Yalnızca izleyeceklerimden'],
            ['hepsi', 'Hepsi'],
          ].map(([k, ad]) => (
            <Cip key={k} secili={filtre === k} onClick={() => setFiltre(k)}>
              {ad}
            </Cip>
          ))}
          <span className="mx-1 text-kraft">·</span>
          {[
            ['hepsi', 'Film + dizi'],
            ['sinema', '🎬 Film'],
            ['dizi', '📺 Dizi'],
          ].map(([k, ad]) => (
            <Cip key={k} secili={tur === k} onClick={() => setTur(k)}>
              {ad}
            </Cip>
          ))}
          {istekVar && (
            <button type="button" onClick={() => (setIstek(BOS), setMetin(''))} className="ml-auto text-kraft hover:underline">
              Temizle
            </button>
          )}
        </div>
      </div>

      {tum === null ? (
        <p className="mt-4 text-sm text-kraft">Etiketler yükleniyor…</p>
      ) : !istekVar ? (
        <p className="mt-4 text-sm text-kraft">
          Toplulukta {new Set(tum.map((b) => `${b.tur}_${b.disId}`)).size} yapım etiketlendi. Film sayfalarındaki “Ruh hâli” kartından sen de etiket ekleyebilirsin.
        </p>
      ) : sonuclar.length === 0 ? (
        <p className="mt-4 text-sm text-kraft">Bu ruh hâline uyan etiketli yapım bulunamadı. Filtreyi “Hepsi” yapmayı ya da daha az seçim yapmayı dene.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {sonuclar.map((x) => (
            <li key={x.k}>
              <Link to={`/${x.b.tur === 'dizi' ? 'dizi' : 'film'}/${x.b.disId}`} className="flex gap-3 rounded-sm bg-kagitKoyu p-2 ring-1 ring-cizgi hover:ring-deniz/50">
                <div className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
                  {x.b.posterUrl && <img src={x.b.posterUrl} alt={x.b.baslik} className="h-full w-full object-cover" loading="lazy" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-murekkep">
                      {x.b.baslik} {x.b.yil && <span className="font-normal text-kraft">({x.b.yil})</span>}
                    </p>
                    <span className="shrink-0 text-xs font-bold text-gise">%{Math.round(Math.min(1, x.puan) * 100)} uyum</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-kraft">{x.gerekce.join(' · ')}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {x.ozet.ruhlar.slice(0, 4).map((r) => (
                      <span key={r.key} className="rounded-full bg-kagit px-1.5 py-0.5 text-[10px] text-murekkep ring-1 ring-cizgi">
                        {etiketBilgi(r.key).ikon} {etiketBilgi(r.key).ad}
                      </span>
                    ))}
                    {plan.has(x.k) && <span className="rounded-full bg-deniz/15 px-1.5 py-0.5 text-[10px] text-deniz">izleyeceklerinde</span>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
