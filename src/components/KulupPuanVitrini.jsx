import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTumGelecekEtkinlikler } from '../hooks/useTumGelecekEtkinlikler.js'
import { kulupPuanlariniGetir } from '../utils/kulupPuanlari.js'

// Anasayfadaki sinema topluluğu vitrini ("Ta'da Yeni Bir Şey Yok" gibi): topluluğun
// son film inceleme etkinliklerini, üyelerin Eleştirmenler bölümünde verdiği
// 10 üzerinden puanlarla yan yana gösterir; yaklaşan filmde puanlar "-" ve
// posterin üstünde "YARIN" / "BUGÜN" / tarih bandı olur. Veri, etkinlik
// kartındaki Eleştirmenler ızgarasıyla (bkz. ElestirmenIzgarasi.jsx) AYNI
// kaynak — ayrıca bir şey girmek gerekmiyor.
const SON_FILM_SAYISI = 3

// "ÖZGÜR ÇAKICI" gibi tamamı büyük harfle kayıtlı adları "Özgür" biçimine çevirir.
function adiDuzelt(s) {
  if (!s) return ''
  if (s.length > 1 && s === s.toLocaleUpperCase('tr-TR')) {
    return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1).toLocaleLowerCase('tr-TR')
  }
  return s
}

// Otomatik kuralın istediğin adı vermediği kişiler için elle belirlenen kısa adlar
// (anahtar = @kullanıcı adı). Yeni üye eklenince buraya satır eklemek yeter;
// eklenmezse otomatik kural devreye girer.
const KISA_AD_ISTISNALARI = {
  kuzeydebiryer: 'Serkan',
  serkanmutlu: 'Serkan M.',
  jeanjacksina: 'Aykut',
  akboynuz: 'Özgür',
}

// Kutularda yer az: sadece ilk ad ("Özgür", "Aykut"); aynı ilk ada sahip iki kişi
// varsa (iki Serkan) soyadının baş harfi eklenir ("Serkan M.", "Serkan S.").
function kisaAdlariUret(uyeler) {
  const ilkAdlar = uyeler.map((u) => adiDuzelt((u.kullaniciAdi || '').trim().split(/\s+/)[0]))
  const sayac = {}
  ilkAdlar.forEach((a) => (sayac[a] = (sayac[a] || 0) + 1))
  const sonuc = {}
  uyeler.forEach((u, i) => {
    const parcalar = (u.kullaniciAdi || '').trim().split(/\s+/)
    const soyadBasi = parcalar.length > 1 ? adiDuzelt(parcalar[parcalar.length - 1]).charAt(0) : ''
    const otomatik = sayac[ilkAdlar[i]] > 1 && soyadBasi ? `${ilkAdlar[i]} ${soyadBasi}.` : ilkAdlar[i]
    sonuc[u.kullaniciId] = KISA_AD_ISTISNALARI[u.kullaniciAdiKisa] || otomatik
  })
  return sonuc
}

function puanGoster(puan) {
  if (puan == null) return '-'
  const onluk = puan * 2
  return Number.isInteger(onluk) ? String(onluk) : onluk.toFixed(1)
}

function bantMetni(iso) {
  const d = new Date(iso)
  const bugun = new Date()
  bugun.setHours(0, 0, 0, 0)
  const gun = new Date(d)
  gun.setHours(0, 0, 0, 0)
  const fark = Math.round((gun - bugun) / 86400000)
  if (fark <= 0) return 'BUGÜN'
  if (fark === 1) return 'YARIN'
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }).toLocaleUpperCase('tr-TR')
}

function filmLinki(e) {
  return e.eserTur === 'dizi' ? `/dizi/${e.eserTmdbId}` : `/film/${e.eserTmdbId}`
}

const ACIK_ANAHTAR = 'kulupPuanVitrini_acik'
const okuAcik = () => {
  try {
    return localStorage.getItem(ACIK_ANAHTAR) !== '0'
  } catch {
    return true
  }
}

// Kartlar için kısa adlı üye sütunları (tüm kartlarda aynı sıra).
function uyeleriCikar(kartlar) {
  const uyeHaritasi = new Map()
  kartlar.forEach((k) => k.elestiriler.forEach((el) => uyeHaritasi.set(el.kullaniciId, el)))
  const kisaAdlar = kisaAdlariUret([...uyeHaritasi.values()])
  return [...uyeHaritasi.keys()].map((uid) => ({ uid, ad: kisaAdlar[uid] })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))
}

function FilmKarti({ etkinlik: e, elestiriler, yaklasanMi, uyeler }) {
  return (
    <Link to={filmLinki(e)} className="flex gap-3 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      <div className="relative h-28 w-[4.5rem] shrink-0 overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
        {e.eserPosterUrl && <img src={e.eserPosterUrl} alt={e.eserBaslik} className="h-full w-full object-cover" />}
        {yaklasanMi && (
          <span className="absolute inset-x-0 top-0 bg-gise py-0.5 text-center font-govde text-[10px] font-bold text-kagit">{bantMetni(e.tarih)}</span>
        )}
      </div>
      <div className="min-w-0 flex-1 self-center">
        <p className="truncate font-baslik text-lg leading-tight text-murekkep">{e.eserBaslik}</p>
        {yaklasanMi && elestiriler.length === 0 && (
          <p className="mt-1 text-xs text-kraft">{new Date(e.tarih).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}</p>
        )}
        {uyeler.length > 0 && (elestiriler.length > 0 || !yaklasanMi) && (
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
            {uyeler.map((u) => {
              const puan = elestiriler.find((el) => el.kullaniciId === u.uid)?.puan
              return (
                <p key={u.uid} className="truncate font-govde text-sm text-murekkep">
                  {u.ad}: <span className="font-bold text-gise">{puanGoster(puan)}</span>
                </p>
              )
            })}
          </div>
        )}
      </div>
    </Link>
  )
}

// Okuma maliyeti: kapalıyken hiçbir puan okunmaz; açıkken yalnızca gelecek etkinlik(ler)in
// puanları, "Geçmiş filmler" açılınca son 3 filmin puanları okunur (hepsi 30 dk önbellekli).
function KulupBolumu({ topluluk }) {
  const [acik, setAcik] = useState(okuAcik)
  const [gecmisAcik, setGecmisAcik] = useState(false)
  const [yaklasanKartlar, setYaklasanKartlar] = useState(null)
  const [gecmisKartlar, setGecmisKartlar] = useState(null)
  const simdi = Date.now()
  const yaklasanlar = topluluk.etkinlikler.filter((e) => new Date(e.tarih).getTime() >= simdi).sort((a, b) => a.tarih.localeCompare(b.tarih))
  const gecmisler = topluluk.etkinlikler.filter((e) => new Date(e.tarih).getTime() < simdi).sort((a, b) => b.tarih.localeCompare(a.tarih))

  useEffect(() => {
    if (!acik || yaklasanKartlar) return
    Promise.all(yaklasanlar.map(async (e) => ({ etkinlik: e, elestiriler: await kulupPuanlariniGetir(e).catch(() => []), yaklasanMi: true }))).then(setYaklasanKartlar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acik])

  useEffect(() => {
    if (!gecmisAcik || gecmisKartlar) return
    // Eleştirisi olan son 3 filmi bulmak için son birkaç geçmiş etkinliğe bakılır.
    const adaylar = gecmisler.slice(0, SON_FILM_SAYISI + 2)
    Promise.all(adaylar.map((e) => kulupPuanlariniGetir(e).catch(() => []))).then((liste) =>
      setGecmisKartlar(
        adaylar
          .map((e, i) => ({ etkinlik: e, elestiriler: liste[i], yaklasanMi: false }))
          .filter((k) => k.elestiriler.length > 0)
          .slice(0, SON_FILM_SAYISI)
      )
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gecmisAcik])

  function degistir() {
    setAcik((a) => {
      try {
        localStorage.setItem(ACIK_ANAHTAR, a ? '0' : '1')
      } catch {
        /* sessizce geç */
      }
      return !a
    })
  }

  const uyeler = uyeleriCikar([...(yaklasanKartlar || []), ...(gecmisAcik ? gecmisKartlar || [] : [])])

  return (
    <div className="mb-10">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link to={`/topluluk/${topluluk.id}`} className="font-baslik text-lg text-gise hover:underline">
          {topluluk.ad}
        </Link>
        <button type="button" onClick={degistir} className="shrink-0 text-xs text-kraft hover:text-deniz" aria-expanded={acik}>
          {acik ? '▴ Kapat' : `▾ Aç${yaklasanlar.length ? ` · ${yaklasanlar.length} yaklaşan film` : ''}`}
        </button>
      </div>
      {acik && (
        <div className="space-y-3">
          {yaklasanlar.length === 0 && <p className="text-xs text-kraft">Planlanmış yeni bir film etkinliği yok.</p>}
          {(yaklasanKartlar || []).map((k) => (
            <FilmKarti key={k.etkinlik.id} {...k} uyeler={uyeler} />
          ))}
          {gecmisler.length > 0 && (
            <button type="button" onClick={() => setGecmisAcik((g) => !g)} className="text-xs text-deniz hover:underline">
              {gecmisAcik ? '▴ Geçmiş filmleri gizle' : '▾ Geçmiş filmler ve puanlar'}
            </button>
          )}
          {gecmisAcik && gecmisKartlar === null && <p className="text-xs text-kraft">Yükleniyor…</p>}
          {gecmisAcik && gecmisKartlar?.length === 0 && <p className="text-xs text-kraft">Henüz puanlanmış geçmiş film yok.</p>}
          {gecmisAcik && (gecmisKartlar || []).map((k) => <FilmKarti key={k.etkinlik.id} {...k} uyeler={uyeler} />)}
        </div>
      )}
    </div>
  )
}

export default function KulupPuanVitrini() {
  const { etkinlikler, yukleniyor } = useTumGelecekEtkinlikler()
  if (yukleniyor) return null
  const filmler = etkinlikler.filter((e) => e.topluluklTur === 'Sinema' && e.eserTmdbId && e.eserTur !== 'kitap' && e.tarih)
  const topluluklar = new Map()
  filmler.forEach((e) => {
    if (!topluluklar.has(e.topluluklId)) topluluklar.set(e.topluluklId, { id: e.topluluklId, ad: e.topluluklAd, etkinlikler: [] })
    topluluklar.get(e.topluluklId).etkinlikler.push(e)
  })
  if (topluluklar.size === 0) return null
  return (
    <>
      {[...topluluklar.values()].map((t) => (
        <KulupBolumu key={t.id} topluluk={t} />
      ))}
    </>
  )
}
