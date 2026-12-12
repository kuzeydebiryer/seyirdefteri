import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { bookintonListesi, bookintondanKatalogaKaydet } from '../utils/yeniCikanKitaplar.js'
import { NIS_EN_AZ, NIS_EN_COK, nisRafOlustur } from '../utils/nisRaflar.js'
import { uyeOldugumKulupler } from '../utils/izlenenler.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import YatayKaydirma from './YatayKaydirma.jsx'

// 📝 Kitap Öneri Listeleri (v358.4) — Bookinton editörlerinin tematik liste yazıları.
// Yalnızca başlık, görsel ve bağlantı (vitrin); yazının kendisi Bookinton'da okunur.
// v358.5 "Rafa aktar": listedeki kitaplar (en fazla 10) Niş Raf olarak kurulur; kaynak
// bağlantısı rafın girişinde kalır, notları üye kendisi yazar.
export default function BookintonOneriListeleri() {
  const { kullanici, profil } = useAuth()
  const git = useNavigate()
  const [listeler, setListeler] = useState(null)
  const [aktariliyor, setAktariliyor] = useState(null) // liste id
  const [durum, setDurum] = useState('')

  useEffect(() => {
    bookintonListesi('oneri')
      .then((v) => setListeler(v.listeler || []))
      .catch(() => setListeler([]))
  }, [])

  if (!listeler?.length) return null

  async function rafaAktar(l) {
    if (!window.confirm(`“${l.baslik}” listesindeki kitaplar senin adına yeni bir Niş Raf olarak kurulsun mu? Sonra düzenleyip not ekleyebilirsin.`)) return
    setAktariliyor(l.id)
    setDurum('Liste okunuyor…')
    try {
      const kulupler = await uyeOldugumKulupler(kullanici.uid)
      if (!kulupler?.length) throw new Error('Raf kurmak için bir topluluğa üye olmalısın.')
      const detay = await bookintonListesi(`oneriDetay_${l.id}`)
      const kitaplar = []
      for (const [i, b] of (detay.kitaplar || []).slice(0, NIS_EN_COK).entries()) {
        setDurum(`Kitaplar kataloğa ekleniyor… (${i + 1}/${Math.min(detay.kitaplar.length, NIS_EN_COK)})`)
        try {
          const kayit = await bookintondanKatalogaKaydet(b)
          kitaplar.push({
            tmdbId: kayit.id,
            tur: 'kitap',
            baslik: kayit.baslik || b.baslik,
            yazar: kayit.yazar || b.yazar || '',
            yil: String(kayit.yil || '').slice(0, 4),
            posterUrl: kayit.posterUrl || b.kapak || '',
            not: '',
          })
        } catch (e) {
          console.error('rafa aktar:', b.baslik, e)
        }
      }
      if (kitaplar.length < NIS_EN_AZ) throw new Error(`Bu listede rafa aktarılabilecek yeterli kitap bulunamadı (${kitaplar.length}/${NIS_EN_AZ}).`)
      const ben = { uid: kullanici.uid, ad: gorunenAdGetir(profil, kullanici.displayName || 'Üye'), avatarUrl: profil?.avatarUrl || '' }
      const kulup = kulupler.find((k) => k.tur === 'Kitap') || kulupler[0]
      const fazla = (detay.toplamBaglanti || 0) > NIS_EN_COK ? ` Listede ${detay.toplamBaglanti} kitap var; rafa ilk ${NIS_EN_COK}'u alındı.` : ''
      const id = await nisRafOlustur(ben, kulup.id, {
        baslik: (detay.baslik || l.baslik).slice(0, 80),
        giris: `Bookinton'un “${detay.baslik || l.baslik}” listesinden aktarıldı.${fazla} Kaynak: ${detay.link || l.link}`.slice(0, 600),
        filmler: kitaplar,
      })
      git(`/raflar/${id}`)
    } catch (e) {
      window.alert(e.message)
    } finally {
      setAktariliyor(null)
      setDurum('')
    }
  }

  return (
    <section className="mb-10">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-baslik text-lg text-murekkep">📝 Kitap Öneri Listeleri</h2>
        <a
          href="https://bookinton.com/blog-kategorisi/gundem/kitap-oneri-listeleri/"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-xs text-kraft hover:text-deniz"
        >
          Tümü · Bookinton ↗
        </a>
      </div>
      {durum && <p className="mb-2 text-xs text-deniz">{durum}</p>}
      <YatayKaydirma>
        {listeler.map((l) => (
          <div key={l.id} className="shrink-0" style={{ width: 220 }}>
            <a href={l.link} target="_blank" rel="noopener noreferrer" className="block">
              <div className="aspect-[16/9] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
                {l.gorsel && <img src={l.gorsel} alt="" className="h-full w-full object-cover" loading="lazy" />}
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-snug text-murekkep hover:text-deniz">{l.baslik}</p>
            </a>
            {kullanici && (
              <button
                type="button"
                onClick={() => rafaAktar(l)}
                disabled={aktariliyor !== null}
                className="mt-1 text-[11px] text-deniz hover:underline disabled:text-kraft disabled:no-underline"
              >
                {aktariliyor === l.id ? 'Aktarılıyor…' : '↪ Rafa aktar'}
              </button>
            )}
          </div>
        ))}
      </YatayKaydirma>
    </section>
  )
}
