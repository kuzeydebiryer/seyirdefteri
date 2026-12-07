import SinemaIkon from './SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { filmEtkinligiGetir, filmEtkinligiKaydet, kulupPuanlariniGetir } from '../utils/kulupPuanlari.js'
import { oneriEkle } from '../utils/etkinlikOnerisi.js'
import KulupOlcutProfili from './KulupOlcutProfili.jsx'
import { gorunenAdGetir } from '../utils/gorunenAd.js'

// Film/dizi sayfasındaki "🎭 Kulüp Eleştirmenleri" paneli: kulüp etkinliğinin
// tarih/saatini girince etkinliği oluşturur (varsa tarihini günceller) ve
// üyelerin bu esere ZATEN verdiği puanları kendiliğinden çeker. Yaklaşan
// etkinlik anasayfa vitrininde "YARIN"/"BUGÜN" bandıyla görünür.
// Film şeridi görünümü: koyu şerit + üstte/altta delikler. Renkler sabit (tema bağımsız).
function Delikler() {
  return (
    <div
      aria-hidden="true"
      style={{
        height: 12,
        backgroundImage: 'linear-gradient(90deg, #f5f0e1 9px, transparent 9px)',
        backgroundSize: '18px 8px',
        backgroundRepeat: 'repeat-x',
        backgroundPosition: '4px center',
      }}
    />
  )
}

export default function KulupElestirmenPaneli({ tur, tmdbId, detay, className = 'mt-6' }) {
  const { kullanici, profil } = useAuth()
  const [acik, setAcik] = useState(false)
  const [topluluklar, setTopluluklar] = useState([])
  const [seciliId, setSeciliId] = useState('')
  const [etkinlik, setEtkinlik] = useState(null)
  const [puanlar, setPuanlar] = useState([])
  const [tarih, setTarih] = useState('')
  const [yukleniyor, setYukleniyor] = useState(false)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [mesaj, setMesaj] = useState('')
  const [adayMi, setAdayMi] = useState(null) // null = bilinmiyor
  const [adayMesgul, setAdayMesgul] = useState(false)

  // Kullanıcının üyesi olduğu Sinema topluluklarını bul.
  useEffect(() => {
    if (!kullanici) return
    let iptal = false
    async function bul() {
      const snap = await getDocs(query(collection(db, 'topluluklar'), where('tur', '==', 'Sinema')))
      const uyeOlunanlar = []
      for (const d of snap.docs) {
        const u = await getDoc(doc(db, 'topluluklar', d.id, 'uyeler', kullanici.uid))
        if (u.exists()) uyeOlunanlar.push({ id: d.id, ...d.data() })
      }
      if (iptal) return
      setTopluluklar(uyeOlunanlar)
      if (uyeOlunanlar.length > 0) setSeciliId(uyeOlunanlar[0].id)
    }
    bul().catch((err) => console.error('Sinema toplulukları bulunamadı:', err))
    return () => {
      iptal = true
    }
  }, [kullanici])

  async function yukle(topluluklId) {
    setYukleniyor(true)
    try {
      const e = await filmEtkinligiGetir(topluluklId, tmdbId)
      setEtkinlik(e)
      setTarih(e?.tarih || '')
      setPuanlar(e ? await kulupPuanlariniGetir(e) : [])
    } finally {
      setYukleniyor(false)
    }
  }

  // Bu yapım kulübün aday havuzunda (Etkinlik Önerileri) mı?
  useEffect(() => {
    if (!acik || !seciliId) return
    let iptal = false
    setAdayMi(null)
    getDocs(query(collection(db, 'etkinlikOnerileri'), where('topluluklId', '==', seciliId), where('eserTmdbId', '==', Number(tmdbId))))
      .then((s) => !iptal && setAdayMi(!s.empty))
      .catch(() => !iptal && setAdayMi(false))
    return () => {
      iptal = true
    }
  }, [acik, seciliId, tmdbId])

  async function adayOner() {
    setAdayMesgul(true)
    try {
      await oneriEkle(seciliId, {
        eser: {
          eserTur: tur,
          eserTmdbId: Number(tmdbId),
          eserBaslik: detay.baslik,
          eserYil: detay.yil || '',
          eserPosterUrl: detay.posterUrl || '',
          yonetmen: (detay.yonetmenler || []).map((y) => y.name).join(', '),
        },
        not: '',
        topluluk,
        kullanici: { uid: kullanici.uid, displayName: gorunenAdGetir(profil, kullanici.displayName) },
      })
      setAdayMi(true)
    } catch (err) {
      setMesaj(`Aday önerilemedi: ${err.message}`)
    } finally {
      setAdayMesgul(false)
    }
  }

  useEffect(() => {
    if (acik && seciliId) yukle(seciliId).catch((err) => console.error(err))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik, seciliId])

  if (!kullanici || topluluklar.length === 0) return null
  const topluluk = topluluklar.find((t) => t.id === seciliId)

  async function kaydet(e) {
    e.preventDefault()
    if (!tarih) return setMesaj('Etkinlik tarih ve saatini seç.')
    setKaydediliyor(true)
    setMesaj('')
    try {
      const eser = {
        eserTur: tur,
        eserTmdbId: Number(tmdbId),
        eserBaslik: detay.baslik,
        eserYil: detay.yil,
        eserPosterUrl: detay.posterUrl || '',
        yonetmen: (detay.yonetmenler || []).map((y) => y.name).join(', '),
      }
      const { yeniMi } = await filmEtkinligiKaydet({
        topluluk,
        eser,
        tarih,
        kullanici: { uid: kullanici.uid, displayName: profil?.adSoyad || kullanici.displayName },
      })
      setMesaj(yeniMi ? 'Etkinlik oluşturuldu. Anasayfada yaklaşan film olarak görünecek.' : 'Etkinlik tarihi güncellendi.')
      await yukle(seciliId)
    } catch (err) {
      setMesaj(`Kaydedilemedi: ${err.message}`)
    } finally {
      setKaydediliyor(false)
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setAcik((a) => !a)}
        aria-expanded={acik}
        className="block w-full max-w-xl overflow-hidden rounded-sm text-left shadow ring-1 ring-black/30"
        style={{ background: '#14141f' }}
      >
        <Delikler />
        <span className="flex items-center justify-between gap-3 px-4 py-2">
          <span className="font-baslik text-base tracking-wide" style={{ color: '#ffd84d' }}>
            <SinemaIkon ad="serit" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Kulüp Eleştirmenleri
          </span>
          <span className="text-sm font-bold text-white">{acik ? '▴ Kapat' : '▾ Aç'}</span>
        </span>
        <Delikler />
      </button>

      {acik && (
        <div className="mt-2 overflow-hidden rounded-sm shadow ring-1 ring-black/30" style={{ background: '#14141f' }}>
        <Delikler />
        <div className="m-2 space-y-3 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
          {topluluklar.length > 1 && (
            <select
              value={seciliId}
              onChange={(e) => setSeciliId(e.target.value)}
              className="w-full rounded-sm bg-kagit px-2 py-1.5 text-xs text-murekkep ring-1 ring-cizgi"
            >
              {topluluklar.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.ad}
                </option>
              ))}
            </select>
          )}
          {topluluklar.length === 1 && <p className="text-xs text-kraft"><SinemaIkon ad="sutun" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />{topluluk?.ad}</p>}

          {!etkinlik && (
            <div className="flex flex-wrap items-center gap-2">
              {adayMi ? (
                <span className="rounded-full bg-kagit px-3 py-1.5 text-xs text-murekkep ring-1 ring-cizgi">✓ Kulübün aday havuzunda</span>
              ) : (
                <button
                  type="button"
                  onClick={adayOner}
                  disabled={adayMesgul || adayMi === null}
                  className="rounded-full bg-gise px-3 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
                >
                  {adayMesgul ? 'Öneriliyor…' : '🗳️ Kulübe aday öner'}
                </button>
              )}
              <span className="text-[11px] text-kraft">Adaylar Sinema Odası’nda oylanır.</span>
            </div>
          )}

          <form onSubmit={kaydet} className="space-y-2">
            <label className="block text-xs text-kraft">Etkinlik tarihi ve saati</label>
            <input
              type="datetime-local"
              value={tarih}
              onChange={(e) => setTarih(e.target.value)}
              className="w-full rounded-sm bg-kagit px-2 py-1.5 text-xs text-murekkep ring-1 ring-cizgi"
            />
            <button
              type="submit"
              disabled={kaydediliyor}
              className="rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
            >
              {kaydediliyor ? 'Kaydediliyor...' : etkinlik ? 'Tarihi Güncelle' : 'Etkinliği Oluştur'}
            </button>
            {mesaj && <p className="text-[11px] text-deniz">{mesaj}</p>}
          </form>

          {etkinlik && (
            <div className="border-t border-cizgi pt-3">
              <p className="mb-1 text-xs uppercase tracking-widest text-kraft">Üyelerin puanları</p>
              {yukleniyor ? (
                <p className="text-xs text-kraft">Yükleniyor...</p>
              ) : puanlar.length === 0 ? (
                <p className="text-xs text-kraft">Henüz kimse bu filme puan vermedi. Puanlar film sayfasındaki yıldızlardan otomatik gelir.</p>
              ) : (
                <div className="flex gap-2 overflow-x-auto rounded-sm p-2" style={{ background: '#14141f' }}>
                  {puanlar.map((p) => (
                    <div key={p.kullaniciId} className="w-36 shrink-0 rounded-sm p-2" style={{ background: '#1f1f2e', border: '2px solid #f5f0e1' }}>
                      <p className="truncate text-xs font-bold text-white">{p.kullaniciAdi}</p>
                      <p className="font-baslik text-3xl leading-none" style={{ color: '#ffd84d' }}>
                        {p.puan != null ? p.puan * 2 : '-'}
                        <span className="text-xs text-white">/10</span>
                      </p>
                      {p.cumle && <p className="mt-1 text-[11px] italic leading-snug text-gray-100">“{p.cumle}”</p>}
                    </div>
                  ))}
                </div>
              )}
              {puanlar.some((p) => p.olcutler && Object.keys(p.olcutler).length > 0) && (
                <div className="mt-2">
                  <KulupOlcutProfili puanlar={puanlar} benimUid={kullanici?.uid} turler={detay?.turler || ''} />
                </div>
              )}
              {tur === 'sinema' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to={`/inceleme/${etkinlik.id}`} className="inline-block rounded-full bg-gise px-3 py-1 font-govde text-[11px] text-kagit">
                    <SinemaIkon ad="senaryo" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />İnceleme Defterini Aç
                  </Link>
                  <Link
                    to={`/toplanti/${etkinlik.id}`}
                    className="inline-block rounded-full px-3 py-1 font-govde text-[11px] font-bold text-[#0b0b10]"
                    style={{ background: '#C9A227' }}
                  >
                    <SinemaIkon ad="klaket" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Sinema Odası
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
        <Delikler />
        </div>
      )}
    </div>
  )
}
