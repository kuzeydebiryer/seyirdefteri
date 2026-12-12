import SinemaIkon from './SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { onbellekli, SAAT } from '../utils/sureliOnbellek.js'
import { db } from '../firebase.js'
import { dijitalOtomatikGetir } from '../utils/dijitalOtomatik.js'
import YatayKaydirma from './YatayKaydirma.jsx'

// Ana sayfa şeritleri (v358.10'dan beri İKİ ayrı şerit, aynı veriden):
//   bolum="dijital"  → "Dijitale Yeni Çıkanlar": elle eklenen dijitaller (dijitalYeniCikanlar,
//                      💻 Dijital etiketli) + TMDB'den otomatik ABD VOD çıkışları (v355)
//   bolum="platform" → "Platformlarda Yeni": platformYeniEklenenler (günlük otomatik tespit +
//                      elle eklenenler)
// v358.10: Elle eklemeye öncelik KALDIRILDI — her iki şerit de yalnızca tarihe göre
// (en yeni önde) sıralanıyor; önceden otomatik eklenenler ilk sıralara hiç giremiyordu.
// Bu yüzden "elle eklenenleri garantiye alan" ayrı sorgular da kaldırıldı (okuma tasarrufu).
// İki bileşen örneği aynı önbellek anahtarını paylaşır → veri bir kez okunur (1 saat).
//
// v358.11: "Platformlarda Yeni" platformlar arasında SIRAYLA dağıtılır (karma görünüm):
// MUBI, Netflix, HBO, Prime Video, Disney, Apple TV, TOD, MUBI Amazon Channel, sonra diğerleri.
// Her platformun kendi içinde en yeni önde. Yalnızca son 14 günün eklemeleri dağıtılır
// (uzun süredir eklemesi olmayan platformun eski filmleri öne çıkmasın).
const PLATFORM_SIRASI = [
  ['mubi amazon', 'MUBI Amazon Channel'], // "mubi"den ÖNCE eşleşmeli
  ['mubi', 'MUBI'],
  ['netflix', 'Netflix'],
  ['hbo', 'HBO'],
  ['max', 'HBO'],
  ['prime', 'Prime Video'],
  ['disney', 'Disney'],
  ['apple', 'Apple TV'],
  ['tod', 'TOD'],
]
const SIRA = ['MUBI', 'Netflix', 'HBO', 'Prime Video', 'Disney', 'Apple TV', 'TOD', 'MUBI Amazon Channel']
const platformAnahtari = (ad) => {
  const k = (ad || '').toLowerCase()
  return PLATFORM_SIRASI.find(([kalip]) => k.includes(kalip))?.[1] || ad || 'Diğer'
}
const PENCERE_GUN = 14

function siraylaDagit(liste) {
  const sinir = Date.now() - PENCERE_GUN * 864e5
  const pencerede = liste.filter((g) => g.siralamaTarihi >= sinir)
  const havuz = pencerede.length >= 8 ? pencerede : liste // çok az yeni varsa pencereyi bırak
  const gruplar = new Map()
  for (const g of [...havuz].sort((a, b) => b.siralamaTarihi - a.siralamaTarihi)) {
    const k = platformAnahtari(g.platformAdi)
    if (!gruplar.has(k)) gruplar.set(k, [])
    gruplar.get(k).push(g)
  }
  // Tanımlı sıra önce; listede olmayan platformlar en yeni eklemelerine göre sona
  const anahtarlar = [...gruplar.keys()].sort((a, b) => {
    const ia = SIRA.indexOf(a)
    const ib = SIRA.indexOf(b)
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    return gruplar.get(b)[0].siralamaTarihi - gruplar.get(a)[0].siralamaTarihi
  })
  const sonuc = []
  for (let tur = 0; sonuc.length < havuz.length; tur++) {
    for (const k of anahtarlar) if (gruplar.get(k)[tur]) sonuc.push(gruplar.get(k)[tur])
  }
  return sonuc
}

function veriyiGetir() {
  const sar = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  return Promise.all([
    onbellekli('platformYeniGelenler', 'v3', SAAT, () =>
      Promise.all([
        getDocs(query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'sinema'), orderBy('tespitTarihi', 'desc'), limit(40))),
        getDocs(query(collection(db, 'platformYeniEklenenler'), where('tur', '==', 'dizi'), orderBy('tespitTarihi', 'desc'), limit(40))),
        getDocs(query(collection(db, 'dijitalYeniCikanlar'), orderBy('tarih', 'desc'), limit(15))),
      ]).then((s) => s.map(sar))
    ),
    dijitalOtomatikGetir().catch(() => []),
  ]).then(([[filmler, diziler, dijitalElle], otomatikOgeler]) => {
    const ms = (t) => t?.toMillis?.() || (t?.seconds ? t.seconds * 1000 : 0)
    const platform = [...filmler, ...diziler].map((d) => ({
      id: d.id,
      tur: d.tur,
      disId: d.disId,
      baslik: d.baslik,
      posterUrl: d.posterUrl,
      platformAdi: d.platformAdi,
      siralamaTarihi: ms(d.tespitTarihi),
    }))

    // Yalnızca belirli bir platforma bağlı olmayan (💻 Dijital) elle kayıtlar
    const elle = dijitalElle
      .filter((t) => !t.platformEtiketi || t.platformEtiketi === '💻 Dijital')
      .map((t) => ({
        id: `dijital_${t.id}`,
        tur: 'sinema',
        disId: t.disId,
        baslik: t.baslik,
        posterUrl: t.posterUrl,
        platformAdi: '💻 Dijital',
        siralamaTarihi: ms(t.tarih),
      }))
    const elleIdler = new Set(elle.map((g) => Number(g.disId)))
    const platformIdler = new Set(platform.filter((g) => g.tur === 'sinema').map((g) => Number(g.disId)))
    const otomatik = otomatikOgeler
      .filter((o) => !o.gizli && !elleIdler.has(Number(o.disId)) && !platformIdler.has(Number(o.disId)))
      .map((o) => ({
        id: `oto_${o.disId}`,
        tur: 'sinema',
        disId: o.disId,
        baslik: o.baslik,
        posterUrl: o.posterUrl,
        platformAdi: '💻 Dijital',
        siralamaTarihi: new Date(`${o.dijitalTarih}T12:00:00`).getTime() || o.eklenme || 0,
      }))

    const tariheGore = (a, b) => b.siralamaTarihi - a.siralamaTarihi
    return {
      dijital: [...elle, ...otomatik].sort(tariheGore).slice(0, 15),
      platform: siraylaDagit(platform).slice(0, 20),
    }
  })
}

export default function PlatformYeniGelenlerBolumu({ bolum = 'platform', siki = false }) {
  const [gelenler, setGelenler] = useState(null)

  useEffect(() => {
    let iptal = false
    veriyiGetir()
      .then((v) => !iptal && setGelenler(v[bolum] || []))
      .catch(() => !iptal && setGelenler([]))
    return () => {
      iptal = true
    }
  }, [bolum])

  if (gelenler !== null && gelenler.length === 0) return null

  const dijitalMi = bolum === 'dijital'
  return (
    <div className={siki ? 'mb-6' : 'mb-10'}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-baslik text-lg text-murekkep">{dijitalMi ? 'Dijitale Yeni Çıkanlar' : 'Platformlarda Yeni'}</h2>
        <Link to={dijitalMi ? '/platform/dijital' : '/platformlar'} className="shrink-0 whitespace-nowrap text-sm text-kraft hover:text-deniz">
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
                <div className="flex h-full w-full items-center justify-center text-2xl opacity-40">
                  <SinemaIkon ad="klaket" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />
                </div>
              )}
              {!dijitalMi && (
                <span className="absolute bottom-1 left-1 rounded-full bg-murekkep/85 px-1.5 py-0.5 text-[9px] text-kagit">{g.platformAdi}</span>
              )}
            </div>
            <p className="mt-1 truncate text-[11px] text-murekkep">{g.baslik}</p>
          </Link>
        ))}
      </YatayKaydirma>
    </div>
  )
}
