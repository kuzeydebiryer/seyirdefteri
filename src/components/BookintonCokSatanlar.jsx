import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { bookintonListesi, kitabiKatalogdaBul } from '../utils/yeniCikanKitaplar.js'
import YatayKaydirma from './YatayKaydirma.jsx'

// 📈 Çok Satanlar (v358.4) — Bookinton'un kitapçı verilerinden derlediği haftalık ilk 10.
// Karta dokununca kitap sitenin kataloğunda bulunup kendi sayfası açılır; bulunamazsa
// Bookinton sayfasına gidilir. Kaynak her zaman görünür.
export default function BookintonCokSatanlar() {
  const [veri, setVeri] = useState(null)
  const [hata, setHata] = useState('')
  const [aciliyor, setAciliyor] = useState(null)
  const git = useNavigate()

  useEffect(() => {
    bookintonListesi('coksatan')
      .then(setVeri)
      .catch((e) => setHata(e.message))
  }, [])

  if (hata || (veri && !veri.kitaplar?.length)) return null
  if (!veri) return null

  async function ac(k) {
    setAciliyor(k.sira)
    try {
      const id = await kitabiKatalogdaBul(k.baslik, k.yazar)
      if (id) return git(`/kitap/${id}`)
      if (k.link) window.open(k.link, '_blank', 'noopener')
    } catch {
      if (k.link) window.open(k.link, '_blank', 'noopener')
    } finally {
      setAciliyor(null)
    }
  }

  return (
    <section className="mb-10">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-baslik text-lg text-murekkep">📈 Çok Satanlar {veri.hafta && <span className="text-xs text-kraft">· {veri.hafta}</span>}</h2>
        <a href="https://bookinton.com/cok-satanlar/" target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs text-kraft hover:text-deniz">
          Kaynak: Bookinton ↗
        </a>
      </div>
      <YatayKaydirma>
        {veri.kitaplar.map((k) => (
          <button key={k.sira} type="button" onClick={() => ac(k)} className="relative shrink-0 text-left" style={{ width: 100 }} disabled={aciliyor === k.sira}>
            <div className="relative aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
              {k.kapak ? (
                <img src={k.kapak} alt="" className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <div className="flex h-full items-center justify-center p-2 text-center font-baslik text-xs text-kraft">{k.baslik}</div>
              )}
              <span className="absolute left-1 top-1 rounded-full bg-murekkep/85 px-1.5 text-[11px] font-bold text-kagit">{k.sira}</span>
              {aciliyor === k.sira && <span className="absolute inset-0 flex items-center justify-center bg-murekkep/40 text-[11px] text-kagit">Açılıyor…</span>}
            </div>
            <p className="mt-1 truncate text-xs text-murekkep">{k.baslik}</p>
            <p className="truncate text-[11px] text-kraft">{k.yazar}</p>
          </button>
        ))}
      </YatayKaydirma>
    </section>
  )
}
