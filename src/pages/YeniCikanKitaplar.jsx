import { useState } from 'react'
import { useTavsiyeler } from '../hooks/useTavsiyeler.js'
import TavsiyeBolumu from '../components/TavsiyeBolumu.jsx'
import YeniCikanKitapEkleme from '../components/YeniCikanKitapEkleme.jsx'
import { araliktaMi, CIRPI_ARALIKLARI, KOLEKSIYON } from '../utils/yeniCikanKitaplar.js'

// 📚 Yeni Çıkan Kitaplar (v358) — ana sayfa şeridinin ve Kitaplar bölümündeki
// alanın "Tümünü Gör" hedefi: tam liste + tek tek ekleme + pratik ekleme paneli.
// v358.4: "Bir Çırpıda" sayfa sayısı süzgeci (?sayfa=0-100 vb. ile de açılır).
export default function YeniCikanKitaplar() {
  const { tavsiyeler, yenidenYukle } = useTavsiyeler('kitap', KOLEKSIYON)
  const mevcutIdler = new Set(tavsiyeler.map((t) => t.disId))
  const mevcutBasliklar = new Set(tavsiyeler.map((t) => (t.baslik || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()))
  const [aralik, setAralik] = useState(() => new URLSearchParams(window.location.search).get('sayfa') || 'hepsi')
  const secili = CIRPI_ARALIKLARI.find((a) => a.k === aralik)
  const gorunen = tavsiyeler.filter((t) => araliktaMi(t, secili))

  return (
    <div>
      <p className="mb-4 text-sm text-kraft">
        Yeni çıkan kitaplar. Tek tek eklemek için “+ Kitap Ekle”, toplu eklemek için aşağıdaki panelden Bookinton'un yeni çıkanlarını seç ya da bir duyuru metnini yapıştır.
      </p>
      <YeniCikanKitapEkleme mevcutIdler={mevcutIdler} mevcutBasliklar={mevcutBasliklar} onEklendi={yenidenYukle} />
      <TavsiyeBolumu
        tur="kitap"
        koleksiyon={KOLEKSIYON}
        tavsiyeler={gorunen}
        yenidenYukle={yenidenYukle}
        baslik="📚 Yeni Çıkan Kitaplar"
        ekleButonuMetni="+ Kitap Ekle"
        yeniCikanModu
        araIcerik={
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-kraft">⏱️ Bir çırpıda:</span>
            {CIRPI_ARALIKLARI.map((a) => (
              <button
                key={a.k}
                type="button"
                onClick={() => setAralik(a.k)}
                className={`rounded-full px-3 py-1 text-xs ring-1 ${aralik === a.k ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagitKoyu text-kraft ring-cizgi'}`}
              >
                {a.ad}
              </button>
            ))}
          </div>
        }
      />
    </div>
  )
}
