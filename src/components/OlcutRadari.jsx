import { olcutKisaAdi } from '../data/puanOlcutleri.js'

// 📊 Ölçüt profili — saf SVG radar grafiği (kütüphanesiz). Eksen: ölçütler (0–5 yıldız).
// seriler: [{ ad, degerler: {key: n}, renk }]. En az 3 ekseni olan seriler çizilir.
// koyu: Sinema Odası gibi sabit koyu zeminlerde (renkler hex) kullanılır; aksi hâlde site
// temasının renkleri (currentColor + Tailwind sınıfları) kullanılır.
export default function OlcutRadari({ eksenler, seriler, koyu = false, boyut = 280 }) {
  const ek = eksenler.filter((key) => seriler.some((s) => typeof s.degerler?.[key] === 'number'))
  if (ek.length < 3) return null
  const pay = 46
  const r = boyut / 2 - pay
  const m = boyut / 2
  const aci = (i) => (Math.PI * 2 * i) / ek.length - Math.PI / 2
  const nokta = (i, deger) => [m + Math.cos(aci(i)) * r * (deger / 5), m + Math.sin(aci(i)) * r * (deger / 5)]
  const izgara = koyu ? 'rgba(255,255,255,.18)' : 'currentColor'
  const yazi = koyu ? '#e8e2d4' : 'currentColor'

  return (
    <figure className={koyu ? '' : 'text-kraft'}>
      {/* Yanlara 40 px taşma payı: uzun eksen adları (Oyunculuk, Atmosfer…) kesilmesin */}
      <svg viewBox={`-40 0 ${boyut + 80} ${boyut}`} width="100%" style={{ maxWidth: boyut + 80 }} role="img" aria-label="Ölçüt profili radar grafiği">
        {[1, 2, 3, 4, 5].map((h) => (
          <polygon
            key={h}
            points={ek.map((_, i) => nokta(i, h).join(',')).join(' ')}
            fill="none"
            stroke={izgara}
            strokeOpacity={koyu ? 1 : 0.25}
            strokeWidth={h === 5 ? 1 : 0.6}
          />
        ))}
        {ek.map((key, i) => {
          const [x, y] = nokta(i, 5)
          const [lx, ly] = nokta(i, 5.9)
          const hiza = Math.abs(lx - m) < 8 ? 'middle' : lx > m ? 'start' : 'end'
          return (
            <g key={key}>
              <line x1={m} y1={m} x2={x} y2={y} stroke={izgara} strokeOpacity={koyu ? 1 : 0.25} strokeWidth="0.6" />
              <text x={lx} y={ly} textAnchor={hiza} dominantBaseline="middle" fontSize="10" fill={yazi}>
                {olcutKisaAdi(key)}
              </text>
            </g>
          )
        })}
        {seriler.map((s) => {
          const noktalar = ek.map((key, i) => nokta(i, typeof s.degerler?.[key] === 'number' ? s.degerler[key] : 0))
          return (
            <g key={s.ad}>
              <polygon points={noktalar.map((p) => p.join(',')).join(' ')} fill={s.renk} fillOpacity="0.22" stroke={s.renk} strokeWidth="2" strokeLinejoin="round" />
              {noktalar.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="2.5" fill={s.renk} />
              ))}
            </g>
          )
        })}
      </svg>
      {seriler.length > 1 && (
        <figcaption className="mt-1 flex flex-wrap justify-center gap-3 text-[11px]" style={koyu ? { color: '#e8e2d4' } : undefined}>
          {seriler.map((s) => (
            <span key={s.ad} className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.renk }} />
              {s.ad}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  )
}
