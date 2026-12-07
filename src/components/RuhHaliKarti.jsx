import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EN_FAZLA_RUH, KIMLER, ODAKLAR, RUHLAR, TEMPOLAR, YUKLER, etiketBilgi, ruhBenzerligi, ruhHaliOzeti } from '../data/ruhHali.js'
import { ruhHaliKaydet, tumRuhHalleriniGetir, yapimRuhHalleriniGetir } from '../utils/ruhHali.js'
import SinemaIkon from './SinemaIkon.jsx'
import { useFren } from '../utils/fren.js'

// 🎭 Film/dizi sayfası: topluluğun ruh hâli özeti + benim etiketlerim + "bu ruh hâlinde başka yapımlar".
function Cip({ secili, onClick, children, kucuk = false, devre = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={devre}
      className={`rounded-full ${kucuk ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} ring-1 transition ${
        secili ? 'bg-gise text-kagit ring-gise' : 'bg-kagit text-murekkep ring-cizgi hover:text-deniz'
      } disabled:opacity-35`}
    >
      {children}
    </button>
  )
}

export default function RuhHaliKarti({ tur, disId, kullanici, meta }) {
  const [belgeler, setBelgeler] = useState(null)
  const [acik, setAcik] = useState(false)
  const [benim, setBenim] = useState({ ruhlar: [], tempo: '', odak: '', yuk: '', kimle: [] })
  const [durum, setDurum] = useState('')
  const [benzerler, setBenzerler] = useState([])
  const { agirKapali } = useFren()

  useEffect(() => {
    let iptal = false
    yapimRuhHalleriniGetir(tur, disId)
      .then((l) => {
        if (iptal) return
        setBelgeler(l)
        const b = l.find((x) => x.kullaniciId === kullanici?.uid)
        if (b) setBenim({ ruhlar: b.ruhlar || [], tempo: b.tempo || '', odak: b.odak || '', yuk: b.yuk || '', kimle: b.kimle || [] })
      })
      .catch(() => setBelgeler([]))
    return () => {
      iptal = true
    }
  }, [tur, disId, kullanici?.uid, durum === 'kaydedildi'])

  const ozet = belgeler ? ruhHaliOzeti(belgeler) : null

  // "Bu ruh hâlinde başka yapımlar" — yalnızca istenince (tüm etiketler okunur, 3 saat önbellek)
  async function benzerleriBul() {
    const tum = await tumRuhHalleriniGetir()
    const gruplar = new Map()
    tum.forEach((b) => {
      const k = `${b.tur}_${b.disId}`
      if (k === `${tur}_${Number(disId)}`) return
      if (!gruplar.has(k)) gruplar.set(k, [])
      gruplar.get(k).push(b)
    })
    const liste = [...gruplar.values()]
      .map((g) => ({ b: g[0], skor: ruhBenzerligi(ozet, ruhHaliOzeti(g)) }))
      .filter((x) => x.skor > 0.35)
      .sort((a, b) => b.skor - a.skor)
      .slice(0, 8)
    setBenzerler(liste.length ? liste : 'yok')
  }

  const degistir = (alan, key, cok = false) =>
    setBenim((b) => {
      setDurum('')
      if (!cok) return { ...b, [alan]: b[alan] === key ? '' : key }
      const v = b[alan].includes(key) ? b[alan].filter((x) => x !== key) : [...b[alan], key]
      return { ...b, [alan]: v }
    })

  async function kaydet() {
    setDurum('kaydediliyor')
    try {
      await ruhHaliKaydet(tur, disId, kullanici.uid, benim, meta)
      setDurum('kaydedildi')
      setAcik(false)
    } catch (e) {
      setDurum(`hata: ${e.message}`)
    }
  }

  const Satir = ({ baslik, liste, alan, cok, sinir }) => (
    <div className="mt-2">
      <p className="mb-1 text-[11px] text-kraft">
        {baslik}
        {sinir && <span className="opacity-70"> (en çok {sinir})</span>}
      </p>
      <div className="flex flex-wrap gap-1">
        {liste.map((x) => {
          const secili = cok ? benim[alan].includes(x.key) : benim[alan] === x.key
          return (
            <Cip key={x.key} secili={secili} kucuk onClick={() => degistir(alan, x.key, cok)} devre={sinir && !secili && benim[alan].length >= sinir}>
              {x.ikon} {x.ad}
            </Cip>
          )
        })}
      </div>
    </div>
  )

  return (
    <section className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-baslik text-base text-murekkep"><SinemaIkon ad="maske" className="h-5 w-5 text-gise" /> Ruh hâli</h3>
        {ozet && <span className="text-[11px] text-kraft">{ozet.kisi} kişinin etiketi</span>}
      </div>

      {!ozet ? (
        <p className="mt-1 text-[11px] text-kraft">Bu yapım nasıl hissettiriyor? Henüz kimse etiketlemedi.</p>
      ) : (
        <div className="mt-2 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {ozet.ruhlar.slice(0, 5).map((r) => (
              <span key={r.key} className="inline-flex items-center gap-1 rounded-full bg-kagit px-2.5 py-1 text-xs text-murekkep ring-1 ring-cizgi">
                {etiketBilgi(r.key)?.ikon} {etiketBilgi(r.key)?.ad}
                <span className="text-[10px] text-kraft">%{Math.round(r.oran * 100)}</span>
              </span>
            ))}
          </div>
          <p className="text-[11px] text-kraft">
            {[ozet.tempo && `${etiketBilgi(ozet.tempo.key).ikon} ${etiketBilgi(ozet.tempo.key).ad} tempo`, ozet.odak && etiketBilgi(ozet.odak.key).ad, ozet.yuk && etiketBilgi(ozet.yuk.key).ad, ozet.kimle[0] && `${etiketBilgi(ozet.kimle[0].key).ad} izlenir`]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      )}

      {kullanici && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setAcik((a) => !a)} className="text-[11px] text-deniz hover:underline">
            {acik ? '▴ Kapat' : benim.ruhlar.length || benim.tempo ? '✏️ Etiketlerimi düzenle' : '＋ Ben etiketleyeyim'}
          </button>
          {ozet && benzerler.length === 0 && !agirKapali && (
            <button type="button" onClick={benzerleriBul} className="text-[11px] text-deniz hover:underline">
              <SinemaIkon ad="ara" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Bu ruh hâlinde başka yapımlar
            </button>
          )}
          <Link to="/ruh-haline-gore" className="text-[11px] text-deniz hover:underline">
            <SinemaIkon ad="secim" className="h-3.5 w-3.5" /> Ruh hâline göre ara
          </Link>
          {durum === 'kaydedildi' && <span className="text-[11px] text-deniz">✓ Kaydedildi</span>}
        </div>
      )}

      {acik && (
        <div className="mt-2 rounded-sm bg-kagit/60 p-2 ring-1 ring-cizgi">
          <Satir baslik="Nasıl hissettirdi?" liste={RUHLAR} alan="ruhlar" cok sinir={EN_FAZLA_RUH} />
          <Satir baslik="Tempo" liste={TEMPOLAR} alan="tempo" />
          <Satir baslik="Neyle sürükleniyor?" liste={ODAKLAR} alan="odak" />
          <Satir baslik="Seyirciden ne istiyor?" liste={YUKLER} alan="yuk" />
          <Satir baslik="Kimle izlenir?" liste={KIMLER} alan="kimle" cok />
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={kaydet} disabled={durum === 'kaydediliyor'} className="rounded-sm bg-gise px-3 py-1 text-xs text-kagit disabled:opacity-40">
              {durum === 'kaydediliyor' ? 'Kaydediliyor…' : 'Etiketleri kaydet'}
            </button>
            <span className="text-[10px] text-kraft">Hepsi isteğe bağlı. Hepsini boşaltıp kaydedersen etiketin silinir.</span>
            {durum.startsWith('hata') && <span className="text-[11px] text-muhur">{durum}</span>}
          </div>
        </div>
      )}

      {Array.isArray(benzerler) && benzerler.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] uppercase tracking-wider text-kraft">Bu ruh hâlinde</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {benzerler.map(({ b, skor }) => (
              <Link key={b.id} to={`/${b.tur === 'dizi' ? 'dizi' : 'film'}/${b.disId}`} className="w-16 shrink-0" title={`Ruh hâli benzerliği %${Math.round(skor * 100)}`}>
                <div className="aspect-[2/3] overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
                  {b.posterUrl && <img src={b.posterUrl} alt={b.baslik} className="h-full w-full object-cover" loading="lazy" />}
                </div>
                <p className="mt-0.5 truncate text-[10px] text-murekkep">{b.baslik}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
      {benzerler === 'yok' && <p className="mt-2 text-[11px] text-kraft">Benzer ruh hâlinde etiketlenmiş başka yapım yok (henüz).</p>}
    </section>
  )
}
