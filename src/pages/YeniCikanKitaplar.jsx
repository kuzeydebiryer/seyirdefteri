import { useTavsiyeler } from '../hooks/useTavsiyeler.js'
import TavsiyeBolumu from '../components/TavsiyeBolumu.jsx'
import YeniCikanKitapEkleme from '../components/YeniCikanKitapEkleme.jsx'
import { KOLEKSIYON } from '../utils/yeniCikanKitaplar.js'

// 📚 Yeni Çıkan Kitaplar (v358) — ana sayfa şeridinin ve Kitaplar bölümündeki
// alanın "Tümünü Gör" hedefi: tam liste + tek tek ekleme + pratik ekleme paneli.
export default function YeniCikanKitaplar() {
  const { tavsiyeler, yenidenYukle } = useTavsiyeler('kitap', KOLEKSIYON)
  const mevcutIdler = new Set(tavsiyeler.map((t) => t.disId))
  const mevcutBasliklar = new Set(tavsiyeler.map((t) => (t.baslik || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()))

  return (
    <div>
      <p className="mb-4 text-sm text-kraft">
        Yeni çıkan kitaplar. Tek tek eklemek için “+ Kitap Ekle”, toplu eklemek için aşağıdaki panelden Bookinton'un yeni çıkanlarını seç ya da bir duyuru metnini yapıştır.
      </p>
      <YeniCikanKitapEkleme mevcutIdler={mevcutIdler} mevcutBasliklar={mevcutBasliklar} onEklendi={yenidenYukle} />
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
