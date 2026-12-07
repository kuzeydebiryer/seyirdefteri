import OlcutRadari from './OlcutRadari.jsx'
import FilmMakarasiIkon from './FilmMakarasiIkon.jsx'
import { kulupOlcutIstatistigi, olcutAdi, olcutleriKur } from '../data/puanOlcutleri.js'

// 📊 Kulübün ölçüt profili (sabit koyu palet): kulüp ortalaması ile benim profilim üst üste,
// altında görüşlerin en çok ayrıştığı ölçütler (standart sapma). Sinema Odası'nda moderatör
// en çok ayrışan ölçütü tek tuşla hızlı ankete dönüştürebilir (onAnketeDonustur).
const yildiz = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

export default function KulupOlcutProfili({ puanlar, benimUid, turler, onAnketeDonustur, baslik = true }) {
  const olcutlu = puanlar.filter((p) => p.olcutler && Object.keys(p.olcutler).length > 0)
  if (olcutlu.length === 0) {
    return (
      <p className="text-[11px] text-[#b9b2a3]">
        Henüz ölçütlü puan veren yok. Film sayfasındaki “🎞️ Ölçütlü puanla” ile eklenir. Etkinlik filminde zarflar toplantı sonundaki ✉️ Ölçüt Turu’nda açılır.
      </p>
    )
  }
  const { ortalama, ayrisma } = kulupOlcutIstatistigi(olcutlu)
  const ben = olcutlu.find((p) => p.kullaniciId === benimUid)?.olcutler
  const eksenler = olcutleriKur(turler).map((o) => o.key)
  // Türe göre listede olmayan ama puanlanmış ölçütleri de eksene ekle.
  Object.keys(ortalama).forEach((k) => !eksenler.includes(k) && eksenler.push(k))
  const seriler = [{ ad: `Kulüp (${olcutlu.length} kişi)`, degerler: ortalama, renk: '#4da3ff' }]
  if (ben) seriler.push({ ad: 'Ben', degerler: ben, renk: '#ffd84d' })
  const belirgin = ayrisma.filter((a) => a.sapma >= 0.6).slice(0, 3)

  return (
    <div className="rounded-sm p-3" style={{ background: '#14141f' }}>
      {baslik && (
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#ffd84d]">
          <FilmMakarasiIkon className="h-4 w-4" /> Ölçüt profili
        </p>
      )}
      <div className="flex justify-center">
        <OlcutRadari eksenler={eksenler} seriler={seriler} koyu boyut={270} />
      </div>
      {belirgin.length > 0 ? (
        <div className="mt-2 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#ffd84d]">En çok ayrıştığınız ölçütler</p>
          {belirgin.map((a, i) => (
            <div key={a.key} className="flex flex-wrap items-center gap-2 rounded-sm bg-white/5 px-2 py-1.5 ring-1 ring-white/10">
              <span className="text-sm text-white">
                {i === 0 && '⚡ '}
                {olcutAdi(a.key)}
              </span>
              <span className="text-[11px] text-[#d9d2c3]">
                {yildiz(a.enAz)}–{yildiz(a.enCok)} ★ · {a.sayi} kişi
              </span>
              {onAnketeDonustur && (
                <button
                  type="button"
                  onClick={() => onAnketeDonustur(a)}
                  className="ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold text-[#0b0b10]"
                  style={{ background: '#ffd84d' }}
                >
                  ⚡ Hızlı ankete dönüştür
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-[#b9b2a3]">Ölçütlerde görüşler birbirine yakın.</p>
      )}
    </div>
  )
}
