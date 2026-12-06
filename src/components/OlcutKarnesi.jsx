import { useEffect, useMemo, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import OlcutRadari from './OlcutRadari.jsx'
import FilmMakarasiIkon from './FilmMakarasiIkon.jsx'
import { kulupOlcutIstatistigi, olcutAdi, olcutleriKur } from '../data/puanOlcutleri.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import { onbellekli, SAAT } from '../utils/sureliOnbellek.js'

// 🎞️ Ölçüt Karnesi (film/dizi sayfası). Kaynak: sayfanın zaten okuduğu eserPuanlari belgeleri →
// ek Firestore maliyeti yok (yalnızca yorum/karşılaştırma için üye adları, 1 gün önbellekli).
//   1) Topluluk radarı (+ benim profilim, + seçilen üye)
//   2) En güçlü / en zayıf yan
//   3) En çok ayrışılan ölçüt
//   4) Ölçüt çubukları (ortalama, kişi sayısı, benim puanım işareti)
//   5) Kısa ölçüt yorumları (spoiler bulanık)
//   6) Üyeyle karşılaştır
const RENK_TOPLULUK = '#3E7C93'
const RENK_BEN = '#B8452F'
const RENK_UYE = '#C9A227'
const y1 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function uyeAdiGetir(uid) {
  return onbellekli('uyeAdi', uid, 24 * SAAT, async () => {
    const s = await getDoc(doc(db, 'kullanicilar', uid))
    return s.exists() ? gorunenAdGetir(s.data(), 'Üye') : 'Üye'
  }).catch(() => 'Üye')
}

export default function OlcutKarnesi({ olcutluPuanlar = [], benimUid, turler, onPuanlaTikla }) {
  const [adlar, setAdlar] = useState({})
  const [secilenUye, setSecilenUye] = useState(null)
  const [acikSpoiler, setAcikSpoiler] = useState({})
  const [tumYorumlar, setTumYorumlar] = useState(false)

  const uidler = olcutluPuanlar.map((p) => p.uid).join(',')
  useEffect(() => {
    let iptal = false
    Promise.all(olcutluPuanlar.map(async (p) => [p.uid, await uyeAdiGetir(p.uid)])).then((ciftler) => {
      if (!iptal) setAdlar(Object.fromEntries(ciftler))
    })
    return () => {
      iptal = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uidler])

  const hesap = useMemo(() => {
    if (olcutluPuanlar.length === 0) return null
    const { ortalama, ayrisma } = kulupOlcutIstatistigi(olcutluPuanlar)
    const sayilar = {}
    olcutluPuanlar.forEach((p) => Object.entries(p.olcutler).forEach(([k, v]) => typeof v === 'number' && (sayilar[k] = (sayilar[k] || 0) + 1)))
    const eksenler = olcutleriKur(turler).map((o) => o.key)
    Object.keys(ortalama).forEach((k) => !eksenler.includes(k) && eksenler.push(k))
    const sirali = Object.entries(ortalama).sort((a, b) => b[1] - a[1])
    return { ortalama, ayrisma, sayilar, eksenler, sirali }
  }, [olcutluPuanlar, turler])

  if (!hesap) {
    return (
      <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
        <p className="flex items-center gap-1.5 font-baslik text-sm text-murekkep">
          <FilmMakarasiIkon className="h-4 w-4 text-gise" /> Ölçüt Karnesi
        </p>
        <p className="mt-1 text-[11px] text-kraft">
          Henüz kimse bu yapımı ölçütleriyle puanlamadı.{' '}
          {onPuanlaTikla && (
            <button type="button" onClick={onPuanlaTikla} className="text-deniz hover:underline">
              İlk karneyi sen doldur →
            </button>
          )}
        </p>
      </div>
    )
  }

  const { ortalama, ayrisma, sayilar, eksenler, sirali } = hesap
  const ben = olcutluPuanlar.find((p) => p.uid === benimUid)
  const uye = secilenUye ? olcutluPuanlar.find((p) => p.uid === secilenUye) : null
  const kisi = olcutluPuanlar.length
  const seriler = [{ ad: `Topluluk (${kisi} kişi)`, degerler: ortalama, renk: RENK_TOPLULUK }]
  if (ben) seriler.push({ ad: 'Ben', degerler: ben.olcutler, renk: RENK_BEN })
  if (uye && uye.uid !== benimUid) seriler.push({ ad: adlar[uye.uid] || 'Üye', degerler: uye.olcutler, renk: RENK_UYE })

  const guclu = sirali.length >= 3 ? sirali[0] : null
  const zayif = sirali.length >= 3 ? sirali[sirali.length - 1] : null
  const ayrisan = ayrisma.find((a) => a.sapma >= 0.6 && a.sayi >= 2)
  const digerleri = olcutluPuanlar.filter((p) => p.uid !== benimUid)
  const yorumlar = olcutluPuanlar
    .filter((p) => p.olcutYorum)
    .sort((a, b) => (b.olcutTarihi?.toMillis?.() || 0) - (a.olcutTarihi?.toMillis?.() || 0))
  const gosterilenYorumlar = tumYorumlar ? yorumlar : yorumlar.slice(0, 3)
  const ort = (p) => {
    const d = Object.values(p.olcutler).filter((x) => typeof x === 'number')
    return d.length ? d.reduce((t, x) => t + x, 0) / d.length : null
  }

  return (
    <section className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-baslik text-base text-murekkep">
          <FilmMakarasiIkon className="h-5 w-5 text-gise" /> Ölçüt Karnesi
        </h3>
        <span className="text-[11px] text-kraft">{kisi} kişinin ölçütlü puanı</span>
      </div>

      {/* 2) Güçlü / zayıf yan  ·  3) En çok ayrışılan */}
      {(guclu || ayrisan) && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
          {guclu && (
            <span className="rounded-full bg-kagit px-2.5 py-1 text-murekkep ring-1 ring-cizgi">
              ▲ En güçlü: <b>{olcutAdi(guclu[0])}</b> {y1(guclu[1])} ★
            </span>
          )}
          {zayif && zayif[0] !== guclu?.[0] && (
            <span className="rounded-full bg-kagit px-2.5 py-1 text-murekkep ring-1 ring-cizgi">
              ▼ En zayıf: <b>{olcutAdi(zayif[0])}</b> {y1(zayif[1])} ★
            </span>
          )}
          {ayrisan && (
            <span className="rounded-full bg-gise/15 px-2.5 py-1 text-murekkep ring-1 ring-gise/40" title="Üyelerin puanlarının en çok dağıldığı ölçüt">
              ⚡ En çok ayrışılan: <b>{olcutAdi(ayrisan.key)}</b> ({y1(ayrisan.enAz)}–{y1(ayrisan.enCok)} ★)
            </span>
          )}
        </div>
      )}

      <div className="mt-2 grid gap-3 md:grid-cols-2 md:items-start">
        {/* 1) Radar */}
        <div>
          <div className="flex justify-center">
            <OlcutRadari eksenler={eksenler} seriler={seriler} boyut={260} />
          </div>
          {/* 6) Üyeyle karşılaştır */}
          {digerleri.length > 0 && (
            <div className="mt-1">
              <p className="mb-1 text-[11px] text-kraft">Karşılaştır:</p>
              <div className="flex flex-wrap gap-1">
                {digerleri.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => setSecilenUye((s) => (s === p.uid ? null : p.uid))}
                    className={`rounded-full px-2 py-0.5 text-[11px] ring-1 ${
                      secilenUye === p.uid ? 'text-kagit ring-transparent' : 'bg-kagit text-murekkep ring-cizgi hover:text-deniz'
                    }`}
                    style={secilenUye === p.uid ? { background: RENK_UYE } : undefined}
                  >
                    {adlar[p.uid] || '…'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 4) Ölçüt çubukları */}
        <ul className="space-y-1.5">
          {eksenler
            .filter((k) => typeof ortalama[k] === 'number')
            .map((k) => {
              const benimki = ben?.olcutler?.[k]
              const uyeninki = uye && uye.uid !== benimUid ? uye.olcutler?.[k] : undefined
              return (
                <li key={k}>
                  <div className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-murekkep">{olcutAdi(k)}</span>
                    <span className="text-kraft">
                      <b className="text-murekkep">{y1(ortalama[k])}</b> ★ · {sayilar[k]} kişi
                      {typeof benimki === 'number' && <span style={{ color: RENK_BEN }}> · sen {y1(benimki)}</span>}
                      {typeof uyeninki === 'number' && <span style={{ color: RENK_UYE }}> · {y1(uyeninki)}</span>}
                    </span>
                  </div>
                  <div className="relative mt-0.5 h-1.5 rounded-full bg-cizgi/60">
                    <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(ortalama[k] / 5) * 100}%`, background: RENK_TOPLULUK }} />
                    {typeof benimki === 'number' && (
                      <span className="absolute -top-0.5 h-2.5 w-0.5 rounded" style={{ left: `calc(${(benimki / 5) * 100}% - 1px)`, background: RENK_BEN }} title={`Senin puanın: ${y1(benimki)}`} />
                    )}
                    {typeof uyeninki === 'number' && (
                      <span className="absolute -top-0.5 h-2.5 w-0.5 rounded" style={{ left: `calc(${(uyeninki / 5) * 100}% - 1px)`, background: RENK_UYE }} />
                    )}
                  </div>
                </li>
              )
            })}
        </ul>
      </div>

      {/* 5) Kısa yorumlar */}
      {yorumlar.length > 0 && (
        <div className="mt-3 border-t border-cizgi pt-2">
          <p className="mb-1.5 text-[11px] uppercase tracking-wider text-kraft">Karne notları</p>
          <ul className="space-y-2">
            {gosterilenYorumlar.map((p) => {
              const o = ort(p)
              const gizli = p.olcutSpoiler && !acikSpoiler[p.uid]
              return (
                <li key={p.uid} className="text-xs">
                  <span className="font-semibold text-murekkep">{adlar[p.uid] || 'Üye'}</span>
                  {o != null && <span className="text-kraft"> · ölçüt ort. {y1(o)} ★</span>}
                  {p.olcutSpoiler && <span className="ml-1 rounded-sm bg-muhur/15 px-1 text-[10px] text-muhur">spoiler</span>}
                  <p
                    className={`mt-0.5 whitespace-pre-line leading-snug text-murekkep ${gizli ? 'cursor-pointer select-none blur-sm' : ''}`}
                    onClick={() => gizli && setAcikSpoiler((a) => ({ ...a, [p.uid]: true }))}
                    title={gizli ? 'Spoiler — görmek için dokun' : undefined}
                  >
                    {p.olcutYorum}
                  </p>
                </li>
              )
            })}
          </ul>
          {yorumlar.length > 3 && (
            <button type="button" onClick={() => setTumYorumlar((t) => !t)} className="mt-1 text-[11px] text-deniz hover:underline">
              {tumYorumlar ? '▴ Daha az' : `▾ Tüm notlar (${yorumlar.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
