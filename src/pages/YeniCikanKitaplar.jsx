import { useTavsiyeler } from '../hooks/useTavsiyeler.js'
import TavsiyeBolumu from '../components/TavsiyeBolumu.jsx'
import YeniCikanKitapEkleme from '../components/YeniCikanKitapEkleme.jsx'
import { KOLEKSIYON } from '../utils/yeniCikanKitaplar.js'

// 📚 Yeni Çıkan Kitaplar (v358) — ana sayfa şeridinin ve Kitaplar bölümündeki
// alanın "Tümünü Gör" hedefi: tam liste + tek tek ekleme + pratik ekleme paneli.
export default function YeniCikanKitaplar() {
  const { tavsiyeler, yenidenYukle } = useTavsiyeler('kitap', KOLEKSIYON)
  const mevcutIdler = new Set(tavsiyeler.map((t) => t.disId))

  return (
    <div>
      <p className="mb-4 text-sm text-kraft">
        Yeni çıkan kitaplar. Tek tek eklemek için “+ Kitap Ekle”, toplu eklemek için duyuru metnini ya da “yeni çıkanlar” sayfasını aşağıdaki panele yapıştır.
      </p>
      <YeniCikanKitapEkleme mevcutIdler={mevcutIdler} onEklendi={yenidenYukle} />
      <TavsiyeBolumu
        tur="kitap"
        koleksiyon={KOLEKSIYON}
        tavsiyeler={tavsiyeler}
        yenidenYukle={yenidenYukle}
        baslik="📚 Yeni Çıkan Kitaplar"
        ekleButonuMetni="+ Kitap Ekle"
        yeniCikanModu
      />
    </div>
  )
}
