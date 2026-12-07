import { useEffect, useState } from 'react'
import { olcutAdi } from '../data/puanOlcutleri.js'
import { arsivGetir, uzlasmaEtiketi } from '../utils/olcutTuru.js'

// ✉️ Ölçüt Turu arşivi (film/dizi sayfası, Ölçüt Karnesi'nin altında). Kulüp toplantısında
// ölçüt ölçüt açılan zarfların özeti: önce → sonra, uzlaşı/ayrışma ve ölçüt başına notlar.
// Yalnızca filmde ölçütlü puan varsa çağrılır → 1 okuma, 6 saat önbellek.
const y = (n) => (n == null ? '—' : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }))
const ort = (d) => (d.length ? d.reduce((t, x) => t + x, 0) / d.length : null)

export default function OlcutTuruArsivi({ tur, disId }) {
  const [a, setA] = useState(null)
  const [acik, setAcik] = useState(false)
  const [secili, setSecili] = useState(null)

  useEffect(() => {
    let iptal = false
    arsivGetir(tur, disId)
      .then((v) => !iptal && setA(v))
      .catch(() => {})
    return () => {
      iptal = true
    }
  }, [tur, disId])

  if (!a) return null
  const kisiler = Object.entries(a.kisiler || {}).sort((x, z) => x[1].ad.localeCompare(z[1].ad, 'tr'))
  const satirlar = (a.sira || [])
    .map((k) => {
      const once = kisiler.map(([, p]) => p.once?.[k]).filter((v) => typeof v === 'number')
      const son = kisiler.map(([, p]) => p.sonra?.[k]).filter((v) => typeof v === 'number')
      return { k, once: ort(once), son: ort(son), etiket: uzlasmaEtiketi(son), notlar: a.notlar?.[k] || [] }
    })
    .filter((s) => s.son != null)
  if (satirlar.length === 0) return null
  const tarih = a.tarih ? new Date(a.tarih).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const degisen = kisiler.reduce((t, [, p]) => t + Object.keys(p.sonra || {}).filter((k) => p.once?.[k] != null && p.sonra[k] !== p.once[k]).length, 0)

  return (
    <div className="mt-3 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <button type="button" onClick={() => setAcik((v) => !v)} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="font-baslik text-base text-murekkep">
          ✉️ Ölçüt Turu <span className="text-xs font-normal text-kraft">· {a.kulup}{tarih && ` · ${tarih}`} · {kisiler.length} kişi, {satirlar.length} ölçüt{degisen > 0 && `, ${degisen} puan tartışmada değişti`}</span>
        </span>
        <span className="text-xs text-deniz">{acik ? '▴' : '▾'}</span>
      </button>
      {acik && (
        <ul className="mt-2 divide-y divide-cizgi">
          {satirlar.map((s) => (
            <li key={s.k} className="py-1.5">
              <button type="button" onClick={() => setSecili(secili === s.k ? null : s.k)} className="flex w-full items-center gap-2 text-left text-sm">
                <span className="min-w-0 flex-1 truncate text-murekkep">{olcutAdi(s.k)}</span>
                {s.notlar.length > 0 && <span className="text-[11px] text-kraft">💬 {s.notlar.length}</span>}
                {s.etiket && <span className="text-[11px] text-kraft">{s.etiket.ad}</span>}
                <span className="w-24 text-right text-murekkep">
                  {s.once != null && Math.abs(s.once - s.son) >= 0.05 && <span className="text-kraft">{y(s.once)} → </span>}
                  <b>{y(s.son)}</b> ★
                </span>
              </button>
              {secili === s.k && (
                <div className="mt-1.5 space-y-1 pl-2 text-[12px]">
                  <p className="flex flex-wrap gap-x-3 text-kraft">
                    {kisiler.map(([uid, p]) => (
                      <span key={uid}>
                        {p.ad}: {p.once?.[s.k] != null && p.sonra?.[s.k] !== p.once[s.k] ? `${y(p.once[s.k])} → ` : ''}
                        <b className="text-murekkep">{y(p.sonra?.[s.k])}</b>
                      </span>
                    ))}
                  </p>
                  {s.notlar.map((n, i) => (
                    <p key={i} className="text-murekkep">
                      <b className="text-deniz">{n.ad}:</b> {n.metin}
                    </p>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
