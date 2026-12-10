import SinemaIkon from './SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { onbellekli, SAAT } from '../utils/sureliOnbellek.js'
import { db } from '../firebase.js'
import { dijitalOtomatikGetir } from '../utils/dijitalOtomatik.js'
import YatayKaydirma from './YatayKaydirma.jsx'

// platformYeniEklenenleriTespitEt Cloud Function'ının (functions/index.js)
// günlük doldurduğu koleksiyondan besleniyor, "Dijitalde Yeni Çıkanlar"a
// elle eklenen filmlerle de birleştiriliyor. Öncelik sırası: TÜM elle
// eklenenler (dijital ya da platform fark etmez) > otomatik tespit edilenler.
//
// ÖNEMLİ: Asıl "filmSorgu"/"diziSorgu" (en son tespitTarihi'ne göre limit 15)
// otomatik tespit YOĞUNSA elle eklenenleri Firestore'dan HİÇ ÇEKMEYEBİLİR —
// sorgu zaten en son 15 kaydı getiriyor, elle eklenen daha eski bir
// tespitTarihi'ne sahipse bu 15'in dışında kalıp hiç gelmez. Client
// tarafında ne kadar iyi sıralarsak sıralayalım, gelmeyen veriyi
// kurtaramayız. Bu yüzden elle eklenenler AYRI, GARANTİLİ bir sorguyla
// (elleEklendiMi == true, limit ayrı) çekilip birleştiriliyor — böylece
// otomatik tespit hacmi ne kadar büyük olursa olsun, elle eklenenler asla
// dışarıda kalmıyor.
export default function PlatformYeniGelenlerBolumu({ siki = false }) {
  const [gelenler, setGelenler] = useState(null)

  useEffect(() => {
    const filmSorgu = query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'sinema'), orderBy('tespitTarihi', 'desc'), limit(15))
    const diziSorgu = query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'dizi'), orderBy('tespitTarihi', 'desc'), limit(15))
    const filmElleSorgu = query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'sinema'), where('elleEklendiMi', '==', true), limit(20))
    const diziElleSorgu = query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'dizi'), where('elleEklendiMi', '==', true), limit(20))
    const dijitalSorgu = query(collection(db, 'dijitalYeniCikanlar'), orderBy('tarih', 'desc'), limit(15))
    // Okuma maliyeti: veriler günde bir (zamanlanmış fonksiyon / elle ekleme) değişir →
    // 1 saat önbellek. Belgeler { docs: [{ id, data() }] } biçimine geri sarılır.
    const sar = (snap) => snap.docs.map((d) => ({ id: d.id, v: d.data() }))
    const ac = (liste) => ({ docs: liste.map((x) => ({ id: x.id, data: () => x.v })) })
    Promise.all([
      onbellekli('platformYeniGelenler', 'tum', SAAT, () =>
        Promise.all([getDocs(filmSorgu), getDocs(diziSorgu), getDocs(filmElleSorgu), getDocs(diziElleSorgu), getDocs(dijitalSorgu)]).then((s) => s.map(sar))
      ),
      // v355: TMDB'den otomatik bulunan ABD dijital (VOD) çıkışları — tek belge, 1 okuma/saat
      dijitalOtomatikGetir().catch(() => []),
    ]).then(
      ([[filmSnap, diziSnap, filmElleSnap, diziElleSnap, dijitalSnap], otomatikOgeler]) => {
        ;[filmSnap, diziSnap, filmElleSnap, diziElleSnap, dijitalSnap] = [filmSnap, diziSnap, filmElleSnap, diziElleSnap, dijitalSnap].map(ac)
        const belgeyeCevir = (d) => ({ id: d.id, ...d.data(), siralamaTarihi: d.data().tespitTarihi?.toMillis?.() || 0 })
        // Aynı kayıt hem "son 15" hem "elle eklenen" sorgusundan gelebilir —
        // Map ile doküman ID'sine göre tekilleştiriliyor.
        const platformHavuzu = new Map()
        ;[...filmSnap.docs, ...diziSnap.docs, ...filmElleSnap.docs, ...diziElleSnap.docs].forEach((d) => {
          platformHavuzu.set(d.id, belgeyeCevir(d))
        })

        // Sadece gerçekten "belirli bir platforma bağlı olmayan" (💻 Dijital
        // etiketli) kayıtlar dahil ediliyor — MUBI/HBO gibi bir platforma
        // eklenip buraya çapraz kaydolan filmler zaten platformHavuzu'nda
        // kendi platform adıyla var, burada tekrar sayılmasın diye elendi.
        // dijitalYeniCikanlar koleksiyonuna otomatik yazım YOK — buradaki her
        // kayıt elle eklenmiştir (elleEklendiMi hep true). Otomatik dijitaller
        // v355'ten beri ayrı tek belgeden geliyor (onbellek/dijitalOtomatik).
        const dijitalFilmler = dijitalSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((t) => !t.platformEtiketi || t.platformEtiketi === '💻 Dijital')
          .map((t) => ({
            id: `dijital_${t.id}`,
            tur: 'sinema',
            disId: t.disId,
            baslik: t.baslik,
            posterUrl: t.posterUrl,
            platformAdi: '💻 Dijital',
            elleEklendiMi: true,
            siralamaTarihi: t.tarih?.toMillis?.() || 0,
          }))

        // Otomatik dijitaller: elle eklenmemiş ve gizlenmemiş olanlar, "otomatik tespit" önceliğinde
        const bilinenIdler = new Set([...dijitalFilmler, ...platformHavuzu.values()].map((g) => `${g.tur}_${g.disId}`))
        const otomatikDijitaller = otomatikOgeler
          .filter((o) => !o.gizli && !bilinenIdler.has(`sinema_${o.disId}`))
          .map((o) => ({
            id: `oto_${o.disId}`,
            tur: 'sinema',
            disId: o.disId,
            baslik: o.baslik,
            posterUrl: o.posterUrl,
            platformAdi: '💻 Dijital',
            elleEklendiMi: false,
            siralamaTarihi: new Date(`${o.dijitalTarih}T12:00:00`).getTime() || o.eklenme || 0,
          }))

        const hepsi = [...dijitalFilmler, ...platformHavuzu.values(), ...otomatikDijitaller]
        // Önce "elle eklendi mi" (öncelik), sonra gerçek tarih (en yeni önde).
        hepsi.sort((a, b) => {
          const oncelikFarki = (b.elleEklendiMi ? 1 : 0) - (a.elleEklendiMi ? 1 : 0)
          if (oncelikFarki !== 0) return oncelikFarki
          return b.siralamaTarihi - a.siralamaTarihi
        })
        setGelenler(hepsi.slice(0, 15))
      }
    )
  }, [])

  if (gelenler !== null && gelenler.length === 0) return null

  return (
    <div className={siki ? "mb-6" : "mb-10"}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-baslik text-lg text-murekkep">Platformlarda Yeni</h2>
        <Link to="/platformlar" className="shrink-0 whitespace-nowrap text-sm text-kraft hover:text-deniz">
          Tümünü Gör ›
        </Link>
      </div>
      <YatayKaydirma>
        {gelenler?.map((g) => (
          <Link key={g.id} to={`/${g.tur === 'sinema' ? 'film' : 'dizi'}/${g.disId}`} className="shrink-0" style={{ width: 104 }}>
            <div className="relative aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
              {g.posterUrl ? (
                <img src={g.posterUrl} alt={g.baslik} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl opacity-40"><SinemaIkon ad="klaket" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" /></div>
              )}
              <span className="absolute bottom-1 left-1 rounded-full bg-murekkep/85 px-1.5 py-0.5 text-[9px] text-kagit">
                {g.platformAdi}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-murekkep">{g.baslik}</p>
          </Link>
        ))}
      </YatayKaydirma>
    </div>
  )
}
