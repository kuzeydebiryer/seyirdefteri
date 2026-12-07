import SinemaIkon, { SimgeliMetin } from '../components/SinemaIkon.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import OscarHeykelIkon from '../components/ikonlar/OscarHeykelIkon.jsx'
import SohbetPaneli from '../components/SohbetPaneli.jsx'
import KulupOscarSeridi from '../components/KulupOscarSeridi.jsx'
import WikidataIceAktar from '../components/WikidataIceAktar.jsx'
import OscarListeGuncelle from '../components/OscarListeGuncelle.jsx'
import {
  sezonOlustur,
  tumSezonlariGetir,
  kategoriEkle,
  kategoriSil,
  kategorilerGetir,
  adayEkle,
  adaySil,
  adaylarGetir,
  sezonuKilitle,
  sezonDuzenle,
  tahminVer,
  tahminleriGetir,
  sonucGir,
  sonucuTemizle,
  skorTablosuHesapla,
  sezonuBitir,
  adayGuncelle,
  kategoriTuru,
  kategoriTuruTahmin,
  kategoriTurunuAyarla,
} from '../utils/oscar.js'

const TMDB_API_KEY = import.meta.env.VITE_TMDB_API_KEY
const TMDB_POSTER = 'https://image.tmdb.org/t/p/w500'
const TMDB_PROFIL = 'https://image.tmdb.org/t/p/w300'

function gunSayisi(torenTarihi) {
  if (!torenTarihi) return null
  const fark = new Date(torenTarihi) - new Date()
  return Math.ceil(fark / (1000 * 60 * 60 * 24))
}

function AdayEkleFormu({ sezonId, kategori, siradakiSira, onEklendi }) {
  const [mod, setMod] = useState('film') // 'film' | 'kisi'
  const [filmDiziTuru, setFilmDiziTuru] = useState(kategori?.bolum === 'dizi' ? 'dizi' : 'film') // 'film' | 'dizi' — hem 'film' modunda hem 'kisi' modunun 2. adımında kullanılıyor
  const [arama, setArama] = useState('')
  const [kisiAdi, setKisiAdi] = useState('') // 'film' modunda: aday filmle ilişkili kişi adı (opsiyonel)
  const [kisiSecili, setKisiSecili] = useState(null) // 'kisi' modunda 1. adımda seçilen kişi
  const [sonuclar, setSonuclar] = useState([])
  const [aramaYukleniyor, setAramaYukleniyor] = useState(false)
  const [ekleniyor, setEkleniyor] = useState(false)

  // 'kisi' modunda henüz bir kişi seçilmediyse kişi aranıyor; kişi seçildikten
  // sonra AYNI arama kutusu bu sefer FİLM/DİZİ aramaya geçiyor — böylece adayın
  // hem kişiyle hem de gerçek bir TMDB kaydıyla bağlantısı kuruluyor (serbest
  // metinle film adı yazmak yerine). Emmy gibi dizi ağırlıklı ödüllerde
  // filmDiziTuru 'dizi'ye çevrilerek TMDB'nin dizi arama uç noktası kullanılıyor
  // — TMDB'de film/dizi ID uzayları bağımsız olduğu için bu ayrım şart.
  async function ara(e) {
    e.preventDefault()
    if (!arama.trim() || !TMDB_API_KEY) return
    setAramaYukleniyor(true)
    try {
      const uc = mod === 'kisi' ? (kisiSecili ? (filmDiziTuru === 'dizi' ? 'tv' : 'movie') : 'person') : filmDiziTuru === 'dizi' ? 'tv' : 'movie'
      const url = `https://api.themoviedb.org/3/search/${uc}?api_key=${TMDB_API_KEY}&language=tr-TR&query=${encodeURIComponent(arama)}`
      const res = await fetch(url)
      const data = await res.json()
      setSonuclar(data.results || [])
    } finally {
      setAramaYukleniyor(false)
    }
  }

  async function sec(secim) {
    if (mod === 'kisi' && !kisiSecili) {
      // 1. adım tamamlandı: kişi seçildi, hemen kaydetmiyoruz — film seçimini bekliyoruz.
      setKisiSecili(secim)
      setArama('')
      setSonuclar([])
      return
    }

    setEkleniyor(true)
    try {
      if (mod === 'kisi') {
        // 2. adım: film/dizi de seçildi, ikisini birlikte, gerçek bir bağlantıyla kaydet.
        await adayEkle(sezonId, kategori.id, {
          tmdbId: secim.id,
          tur: filmDiziTuru,
          filmBasligi: secim.title || secim.name,
          filmYili: (secim.release_date || secim.first_air_date) ? (secim.release_date || secim.first_air_date).slice(0, 4) : '',
          posterUrl: secim.poster_path ? `${TMDB_POSTER}${secim.poster_path}` : '',
          kisiTmdbId: kisiSecili.id,
          kisiAdi: kisiSecili.name,
          kisiFotoUrl: kisiSecili.profile_path ? `${TMDB_PROFIL}${kisiSecili.profile_path}` : '',
          sira: siradakiSira,
        })
      } else {
        await adayEkle(sezonId, kategori.id, {
          tmdbId: secim.id,
          tur: filmDiziTuru,
          filmBasligi: secim.title || secim.name,
          filmYili: (secim.release_date || secim.first_air_date) ? (secim.release_date || secim.first_air_date).slice(0, 4) : '',
          posterUrl: secim.poster_path ? `${TMDB_POSTER}${secim.poster_path}` : '',
          kisiAdi,
          sira: siradakiSira,
        })
      }
      setArama('')
      setKisiAdi('')
      setKisiSecili(null)
      setSonuclar([])
      onEklendi()
    } finally {
      setEkleniyor(false)
    }
  }

  return (
    <div className="mt-2 space-y-2 rounded-sm bg-kagit p-2 ring-1 ring-cizgi">
      <div className="flex gap-1">
        {[
          { id: 'film', etiket: 'Film/Dizi' },
          { id: 'kisi', etiket: 'Kişi (Oyuncu/Yönetmen)' },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMod(m.id)
              setSonuclar([])
              setKisiSecili(null)
              setArama('')
            }}
            className={`rounded-sm px-2 py-1 font-govde text-[11px] ${
              mod === m.id ? 'bg-murekkep text-kagit' : 'bg-kagitKoyu text-kraft ring-1 ring-cizgi'
            }`}
          >
            <SimgeliMetin metin={m.etiket} />
          </button>
        ))}
      </div>

      {(mod === 'film' || (mod === 'kisi' && kisiSecili)) && (
        <div className="flex gap-1">
          {[
            { id: 'film', etiket: '🎬 Film' },
            { id: 'dizi', etiket: '📺 Dizi' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFilmDiziTuru(t.id)
                setSonuclar([])
                setArama('')
              }}
              className={`rounded-sm px-2 py-0.5 text-[10px] ${
                filmDiziTuru === t.id ? 'bg-deniz text-kagit' : 'bg-kagit text-kraft ring-1 ring-cizgi'
              }`}
            >
              <SimgeliMetin metin={t.etiket} />
            </button>
          ))}
        </div>
      )}

      {mod === 'kisi' && kisiSecili && (
        <div className="flex items-center gap-2 rounded-sm bg-kagitKoyu px-2 py-1.5 ring-1 ring-cizgi">
          {kisiSecili.profile_path && (
            <img src={`${TMDB_PROFIL}${kisiSecili.profile_path}`} alt={kisiSecili.name} className="h-8 w-6 shrink-0 rounded-sm object-cover" />
          )}
          <p className="min-w-0 flex-1 truncate text-xs text-murekkep">
            <span className="text-kraft">Seçili kişi:</span> {kisiSecili.name}
          </p>
          <button
            type="button"
            onClick={() => {
              setKisiSecili(null)
              setSonuclar([])
              setArama('')
            }}
            className="shrink-0 text-[11px] text-kraft hover:text-muhur"
          >
            Değiştir
          </button>
        </div>
      )}

      <form onSubmit={ara} className="flex gap-2">
        <input
          type="text"
          value={arama}
          onChange={(e) => setArama(e.target.value)}
          placeholder={
            mod === 'kisi'
              ? kisiSecili
                ? `Şimdi ${filmDiziTuru === 'dizi' ? 'diziyi' : 'filmi'} ara... (ör. ${filmDiziTuru === 'dizi' ? 'Severance' : 'The Odyssey'})`
                : 'Oyuncu/yönetmen ara...'
              : `${filmDiziTuru === 'dizi' ? 'Dizi' : 'Film'} ara...`
          }
          className="flex-1 rounded-sm bg-kagitKoyu px-2 py-1 text-xs text-murekkep ring-1 ring-cizgi"
        />
        {mod === 'film' && (
          <input
            type="text"
            value={kisiAdi}
            onChange={(e) => setKisiAdi(e.target.value)}
            placeholder="Kişi adı (opsiyonel)"
            className="w-36 rounded-sm bg-kagitKoyu px-2 py-1 text-xs text-murekkep ring-1 ring-cizgi"
          />
        )}
        <button type="submit" className="rounded-sm bg-deniz px-2 py-1 font-govde text-xs text-kagit">
          {aramaYukleniyor ? '...' : 'Ara'}
        </button>
      </form>
      {sonuclar.length > 0 && (
        <div className="grid grid-cols-6 gap-1.5">
          {sonuclar.slice(0, 12).map((sonuc) => {
            const kisiAraniyor = mod === 'kisi' && !kisiSecili
            const foto = kisiAraniyor ? sonuc.profile_path : sonuc.poster_path
            const ad = kisiAraniyor ? sonuc.name : sonuc.title || sonuc.name
            return (
              <button key={sonuc.id} onClick={() => sec(sonuc)} disabled={ekleniyor} className="text-left disabled:opacity-40">
                <div className="aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
                  {foto && <img src={`${kisiAraniyor ? TMDB_PROFIL : TMDB_POSTER}${foto}`} alt={ad} className="h-full w-full object-cover" />}
                </div>
                <p className="truncate text-[10px] text-murekkep">{ad}</p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function Oscar({
  torenTuru = 'oscar',
  baslik = 'Oscar Yolculuğu',
  ustSayfaLinki = '/odul-toreni',
  ustSayfaEtiketi = '← Ödüller',
  varsayilanSezonAdi = '99. Akademi Ödülleri',
  varsayilanTorenTarihi = '2027-03-14',
}) {
  const { kullanici, profil } = useAuth()
  const [sezon, setSezon] = useState(null)
  const [gecmisSezonlar, setGecmisSezonlar] = useState([])
  const [kategoriler, setKategoriler] = useState([])
  const [adaylar, setAdaylar] = useState([])
  const [tahminler, setTahminler] = useState([])
  const [yukleniyor, setYukleniyor] = useState(true)

  const [sezonAdi, setSezonAdi] = useState(varsayilanSezonAdi)
  const [torenTarihi, setTorenTarihi] = useState(varsayilanTorenTarihi)
  const [yeniKategoriAdi, setYeniKategoriAdi] = useState('')
  const [aciKategoriId, setAciKategoriId] = useState(null)
  const [kilitlemeIsleniyor, setKilitlemeIsleniyor] = useState(false)
  const [bitirmeIsleniyor, setBitirmeIsleniyor] = useState(false)
  const [topluAcik, setTopluAcik] = useState(false)
  const [wikidataAcik, setWikidataAcik] = useState(false)
  const [guncelleAcik, setGuncelleAcik] = useState(false)
  const [sezonDuzenleAcik, setSezonDuzenleAcik] = useState(false)
  const [sezonDuzenleAdi, setSezonDuzenleAdi] = useState('')
  const [sezonDuzenleTarihi, setSezonDuzenleTarihi] = useState('')
  const [topluMetin, setTopluMetin] = useState('')
  // 'otomatik': her kategori bloğu adına göre film ya da dizi olarak aranır (Altın Küre gibi karışık
  // törenlerde tek yapıştırma yeter). 'film' / 'dizi': tüm yapıştırma için zorla.
  const [topluFilmDiziTuru, setTopluFilmDiziTuru] = useState('otomatik')
  const [bolum, setBolum] = useState('film') // karışık törende görünen bölüm: 'film' | 'dizi'
  const [onarimDurumu, setOnarimDurumu] = useState('')
  // 'otomatik': kategori adına bakar — oyuncu/yönetmen kategorilerinde kişi birincil (fotoğraf + altında
  // film), diğerlerinde eser birincil. 'kisi' / 'eser': tüm yapıştırma için zorla.
  const [topluMod, setTopluMod] = useState('otomatik')
  const [topluBulunamayanlar, setTopluBulunamayanlar] = useState([])
  const [topluCalisiyor, setTopluCalisiyor] = useState(false)
  const [topluIlerleme, setTopluIlerleme] = useState('')

  async function hepsiniYukle() {
    setYukleniyor(true)
    const tumSezonlar = await tumSezonlariGetir(torenTuru)
    const bitmemis = tumSezonlar.find((s) => !s.bittiMi) || null
    setSezon(bitmemis)
    setGecmisSezonlar(tumSezonlar.filter((s) => s.bittiMi))
    if (bitmemis) {
      const [k, a, t] = await Promise.all([kategorilerGetir(bitmemis.id), adaylarGetir(bitmemis.id), tahminleriGetir(bitmemis.id)])
      setKategoriler(k)
      setAdaylar(a)
      setTahminler(t)
      // Eski sezonlar `kilitli` alanı olmadan oluşturulmuştu — Firestore
      // kuralı bu alanın var olmasını bekliyor, o yüzden ilk açılışta
      // sessizce onarıyoruz (tek seferlik, sonraki yüklemede tekrar tetiklenmez).
      if (bitmemis.kilitli === undefined) {
        sezonuKilitle(bitmemis.id, false)
          .then(() => setSezon((s) => (s?.id === bitmemis.id ? { ...s, kilitli: false } : s)))
          .catch(() => {})
      }
    }
    setYukleniyor(false)
  }

  useEffect(() => {
    hepsiniYukle()
  }, [])

  async function sezonuOlustur(e) {
    e.preventDefault()
    if (!sezonAdi.trim() || !kullanici) return
    await sezonOlustur(kullanici, { ad: sezonAdi, torenTarihi, torenTuru })
    hepsiniYukle()
  }

  // Yayıncı/kanal adı satır sonunda parantez içinde geliyorsa ("Hacks (HBO
  // Max)" gibi — Emmy adaylık listelerinde standart bir biçim) TMDB
  // aramasını bozuyordu, temizliyoruz.
  function parantezTemizle(metin) {
    return metin.replace(/\s*\([^)]*\)\s*$/, '').trim()
  }

  // Wikipedia'dan (özellikle markdown'a çeviren bir araçla) kopyalanan
  // satırlarda "* " madde işareti ve "[İsim](url)" link biçimi kalabiliyor —
  // ikisi de arama sorgusuna karışıp yanlış eşleşmeye yol açıyordu.
  function satirTemizle(satir) {
    return satir
      .replace(/^[*\-•]\s*/, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .trim()
  }

  // Sonuç `_tur` alanıyla döner ('film' | 'dizi'). Dizi kategorisinde dizi bulunamazsa film olarak da
  // denenir (TV filmleri, stand-up gösterileri TMDB'de çoğunlukla "film" kaydıdır).
  async function tmdbdeFilmAra(isim, tur = 'film') {
    if (!TMDB_API_KEY) return null
    const temizIsim = parantezTemizle(isim)
    const ara = async (t) => {
      const uc = t === 'dizi' ? 'tv' : 'movie'
      const url = `https://api.themoviedb.org/3/search/${uc}?api_key=${TMDB_API_KEY}&language=tr-TR&query=${encodeURIComponent(temizIsim)}`
      try {
        const res = await fetch(url)
        const data = await res.json()
        const ilk = data.results?.[0]
        return ilk ? { ...ilk, _tur: t } : null
      } catch {
        return null
      }
    }
    return (await ara(tur)) || (tur === 'dizi' ? await ara('film') : null)
  }

  async function tmdbdeKisiAra(isim) {
    if (!TMDB_API_KEY) return null
    const url = `https://api.themoviedb.org/3/search/person?api_key=${TMDB_API_KEY}&language=tr-TR&query=${encodeURIComponent(isim.trim())}`
    try {
      const res = await fetch(url)
      const data = await res.json()
      return data.results?.[0] || null
    } catch {
      return null
    }
  }

  // Format: boş satırla ayrılmış bloklar. Her bloğun ilk satırı kategori adı,
  // sonraki satırlar üç şekilden biri olabilir:
  //   1. "Film/Dizi Adı" — sade, sadece eser (En İyi Film/Dizi gibi kategoriler)
  //   2. "Film/Dizi Adı | Kişi Adı" — eser BİRİNCİL, kişi etiket (Yönetmenlik gibi)
  //   3. "Kişi Adı – Film/Dizi Adı" — kişi BİRİNCİL, eser bağlam (Oyunculuk
  //      kategorileri — Wikipedia'nın kendi adaylık tablolarında birebir bu
  //      formatta geliyor: "Sterling K. Brown – Paradise (Hulu)"). Kişi hem
  //      isimle hem TMDB'deki gerçek kaydıyla (fotoğraf dahil) ekleniyor, eser
  //      de ayrıca aranıp bağlanıyor — ikisi de gerçek TMDB kayıtları.
  // topluFilmDiziTuru: bu yapıştırmadaki TÜM satırlar için film mi dizi mi
  // aranacağını belirliyor (Emmy gibi tören bazında neredeyse hep aynı türde
  // olduğu için tek bir seçim yeterli — karışık bir yapıştırmada kullanıcı
  // iki ayrı seferde, türü değiştirerek yapıştırabilir).
  // Kişi birincil kategori mi? (Oyuncu/Yönetmen — "Oyuncu Kadrosu" hariç; İngilizce adlar da)
  const kisiKategorisiMi = (ad) => {
    const k = ad.toLocaleLowerCase('tr-TR')
    if (/kadro|cast(ing)?\b|ensemble/.test(k)) return false
    return /oyuncu|yönetmen|actor|actress|performance|director|directing/.test(k)
  }

  async function topluEkleYap() {
    const bloklar = topluMetin
      .split(/\n\s*\n/)
      .map((b) => b.split('\n').map((s) => s.trim()).filter(Boolean))
      .filter((b) => b.length > 0)

    if (bloklar.length === 0) return
    setTopluCalisiyor(true)
    setTopluBulunamayanlar([])
    const bulunamayanlar = []
    const filmBilgisi = (film, yedekAd, blokTuru) => ({
      tmdbId: film?.id ?? null,
      tur: film?._tur || blokTuru,
      filmBasligi: film?.title || film?.name || yedekAd,
      filmYili: film && (film.release_date || film.first_air_date) ? (film.release_date || film.first_air_date).slice(0, 4) : '',
      posterUrl: film?.poster_path ? `${TMDB_POSTER}${film.poster_path}` : '',
    })
    try {
      let toplamFilm = bloklar.reduce((n, b) => n + b.length - 1, 0)
      let islenen = 0
      for (const blok of bloklar) {
        const [kategoriAdi, ...filmSatirlari] = blok
        setTopluIlerleme(`"${kategoriAdi}" kategorisi oluşturuluyor...`)
        const blokTuru = topluFilmDiziTuru === 'otomatik' ? kategoriTuruTahmin(kategoriAdi) : topluFilmDiziTuru
        await kategoriEkle(sezon.id, { ad: kategoriAdi, sira: kategoriler.length, tur: blokTuru })
        const guncelKategoriler = await kategorilerGetir(sezon.id)
        const kategori = guncelKategoriler.find((k) => k.ad === kategoriAdi)
        if (!kategori) continue
        const kisiBirincil = topluMod === 'kisi' || (topluMod === 'otomatik' && kisiKategorisiMi(kategoriAdi))

        let sira = 0
        for (const satirHam of filmSatirlari) {
          const satir = satirTemizle(satirHam)
          if (!satir) continue
          islenen++

          // Satırı eser + kişi olarak ayır. Desteklenen biçimler:
          //   "Eser | Kişi"   (her modda)
          //   "Kişi – Eser" ve "Kişi (Eser)"   (yalnızca kişi birincilken — eser birincilde parantez
          //   kanal/yayıncı adı sayılıp silinir, uzun tire de film adının parçası olabilir)
          let eserAdi = satir
          let kisiMetni = ''
          if (satir.includes('|')) {
            ;[eserAdi, kisiMetni] = satir.split('|').map((x) => x.trim())
          } else if (kisiBirincil) {
            const esleme = satir.match(/^(.+?)\s+[–—]\s+(.+)$/) || satir.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
            kisiMetni = esleme ? esleme[1].trim() : satir
            eserAdi = esleme ? esleme[2].trim() : ''
          }

          if (kisiBirincil && kisiMetni) {
            // Birden çok kişi varsa ("Javier Calvo, Javier Ambrossi") fotoğraf ilk kişiden, ad olduğu gibi.
            const isimler = kisiMetni.split(/\s*,\s*|\s+(?:ve|&|and)\s+/).filter(Boolean)
            setTopluIlerleme(`(${islenen}/${toplamFilm}) "${isimler[0]}" aranıyor...`)
            const [kisi, film] = await Promise.all([
              tmdbdeKisiAra(isimler[0]),
              eserAdi ? tmdbdeFilmAra(eserAdi, blokTuru) : Promise.resolve(null),
            ])
            if (kisi) {
              await adayEkle(sezon.id, kategori.id, {
                ...filmBilgisi(film, eserAdi, blokTuru),
                kisiTmdbId: kisi.id,
                kisiAdi: isimler.length > 1 ? kisiMetni : kisi.name,
                kisiFotoUrl: kisi.profile_path ? `${TMDB_PROFIL}${kisi.profile_path}` : '',
                sira: sira++,
              })
              if (eserAdi && !film) bulunamayanlar.push(`${kategoriAdi}: "${eserAdi}" (film bulunamadı, kişi eklendi)`)
              continue
            }
            bulunamayanlar.push(`${kategoriAdi}: "${isimler[0]}" (kişi bulunamadı, film olarak eklenmeye çalışıldı)`)
            if (!eserAdi) continue
          }

          // Eser birincil: afiş + (varsa) kişi adları etiket olarak.
          setTopluIlerleme(`(${islenen}/${toplamFilm}) "${eserAdi}" aranıyor...`)
          const film = await tmdbdeFilmAra(eserAdi, blokTuru)
          if (film) {
            await adayEkle(sezon.id, kategori.id, { ...filmBilgisi(film, eserAdi, blokTuru), kisiAdi: kisiMetni || '', sira: sira++ })
          } else {
            bulunamayanlar.push(`${kategoriAdi}: "${eserAdi}" (bulunamadı, eklenmedi)`)
          }
        }
      }
      setTopluMetin('')
      setTopluAcik(false)
      setTopluBulunamayanlar(bulunamayanlar)
      hepsiniYukle()
    } finally {
      setTopluCalisiyor(false)
      setTopluIlerleme('')
    }
  }

  // 📺 Onarım: dizi bölümündeki kategorilerde film olarak eşleşmiş adayları TMDB'de dizi olarak yeniden arar
  // (eski "tek tür" toplu eklemede dizi adayları film aramasına düşüyordu). Kişi bilgisi korunur.
  async function dizileriOnar(onarilacaklar) {
    let duzelen = 0
    const kalan = []
    for (const [i, a] of onarilacaklar.entries()) {
      setOnarimDurumu(`(${i + 1}/${onarilacaklar.length}) "${a.filmBasligi}" dizi olarak aranıyor…`)
      const dizi = await tmdbdeFilmAra(a.filmBasligi, 'dizi')
      if (dizi && dizi._tur === 'dizi') {
        await adayGuncelle(a.id, {
          tmdbId: dizi.id,
          tur: 'dizi',
          filmBasligi: dizi.name || a.filmBasligi,
          filmYili: (dizi.first_air_date || '').slice(0, 4),
          posterUrl: dizi.poster_path ? `${TMDB_POSTER}${dizi.poster_path}` : a.posterUrl || '',
        })
        duzelen++
      } else {
        kalan.push(a.filmBasligi)
        await adayGuncelle(a.id, { turOnaylandi: true }).catch(() => {}) // gerçekten film (TV filmi, stand-up): bir daha sorma
      }
    }
    for (const k of kategoriler) if (!k.tur) await kategoriTurunuAyarla(k.id, kategoriTuru(k, adaylar.filter((a) => a.kategoriId === k.id))).catch(() => {})
    setOnarimDurumu(`✓ ${duzelen} aday diziye çevrildi.${kalan.length ? ` Dizi olarak bulunamayanlar (film kaydı kaldı): ${kalan.join(', ')}` : ''}`)
    hepsiniYukle()
  }

  async function kategoriEkleTiklandi(e) {
    e.preventDefault()
    if (!yeniKategoriAdi.trim() || !sezon) return
    await kategoriEkle(sezon.id, { ad: yeniKategoriAdi, sira: kategoriler.length, tur: karisik ? bolum : undefined })
    setYeniKategoriAdi('')
    hepsiniYukle()
  }

  async function kategoriSilTiklandi(kategoriId) {
    if (!window.confirm('Bu kategoriyi ve tüm adaylarını silmek istediğine emin misin?')) return
    await kategoriSil(kategoriId)
    hepsiniYukle()
  }

  async function adaySilTiklandi(adayId) {
    await adaySil(adayId)
    hepsiniYukle()
  }

  async function kilitlemeDegistir() {
    const yeniDurum = !sezon.kilitli
    const mesaj = yeniDurum
      ? 'Tahminleri kilitlemek istediğine emin misin? Kilitlendikten sonra kimse tahminini değiştiremez.'
      : 'Kilidi açmak istediğine emin misin? Herkes tekrar tahminini değiştirebilir hale gelir.'
    if (!window.confirm(mesaj)) return
    setKilitlemeIsleniyor(true)
    try {
      await sezonuKilitle(sezon.id, yeniDurum)
      setSezon((s) => ({ ...s, kilitli: yeniDurum }))
    } finally {
      setKilitlemeIsleniyor(false)
    }
  }

  async function tahminSec(kategoriId, adayId) {
    if (!kullanici || sezon.kilitli) return
    try {
      await tahminVer(sezon.id, kategoriId, kullanici, profil, adayId)
      setTahminler((onceki) => {
        const digerleri = onceki.filter((t) => !(t.kategoriId === kategoriId && t.kullaniciId === kullanici.uid))
        return [...digerleri, { kategoriId, kullaniciId: kullanici.uid, kullaniciAdi: gorunenAdGetir(profil, 'Sen'), adayId }]
      })
    } catch (e) {
      window.alert('Tahmin kaydedilemedi: ' + (e?.message || 'bilinmeyen bir hata oluştu.'))
    }
  }

  async function sonucSec(kategoriId, adayId) {
    const kategori = kategoriler.find((k) => k.id === kategoriId)
    // Aynı adaya tekrar tıklanırsa sonucu temizle (yanlışlıkla girilmişse geri almak için)
    if (kategori?.kazananAdayId === adayId) {
      await sonucuTemizle(kategoriId)
      setKategoriler((onceki) => onceki.map((k) => (k.id === kategoriId ? { ...k, kazananAdayId: null } : k)))
    } else {
      await sonucGir(kategoriId, adayId)
      setKategoriler((onceki) => onceki.map((k) => (k.id === kategoriId ? { ...k, kazananAdayId: adayId } : k)))
    }
  }

  async function sezonuBitirTiklandi() {
    const skorTablosu = skorTablosuHesapla(kategoriler, tahminler)
    if (skorTablosu.length === 0) {
      window.alert('Kimse tahmin vermediği için bir Kahin belirlenemiyor.')
      return
    }
    const kahin = skorTablosu[0]
    if (
      !window.confirm(
        `Sezonu bitirip "${kahin.kullaniciAdi}" kişisini ${kahin.dogru} doğru tahminle bu sezonun Kahini ilan etmek istediğine emin misin? Bu işlem geri alınamaz.`
      )
    )
      return
    setBitirmeIsleniyor(true)
    try {
      await sezonuBitir(sezon.id, kahin.kullaniciId, kahin.kullaniciAdi)
      hepsiniYukle()
    } finally {
      setBitirmeIsleniyor(false)
    }
  }

  if (yukleniyor) return <p className="text-sm text-kraft">Yükleniyor...</p>

  if (!sezon) {
    return (
      <div>
        <Link to={ustSayfaLinki} className="mb-2 inline-block text-xs text-kraft hover:text-deniz">
          {ustSayfaEtiketi}
        </Link>
        <h1 className="font-baslik text-2xl text-murekkep mb-1 flex items-center gap-2"><OscarHeykelIkon boyut={22} /> {baslik}</h1>
        <p className="mb-6 text-sm text-kraft">
          {gecmisSezonlar.length > 0 ? 'Yeni bir sezon henüz başlamadı.' : 'Henüz bir sezon oluşturulmadı.'}
        </p>
        {kullanici && (
          <form onSubmit={sezonuOlustur} className="mb-8 max-w-sm space-y-3 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
            <div>
              <label className="block text-xs uppercase tracking-widest text-kraft mb-1">Sezon Adı</label>
              <input
                type="text"
                value={sezonAdi}
                onChange={(e) => setSezonAdi(e.target.value)}
                className="w-full rounded-sm bg-kagit px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-widest text-kraft mb-1">Tören Tarihi</label>
              <input
                type="date"
                value={torenTarihi}
                onChange={(e) => setTorenTarihi(e.target.value)}
                className="w-full rounded-sm bg-kagit px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
              />
            </div>
            <button type="submit" className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit">
              Sezonu Oluştur
            </button>
          </form>
        )}

        {gecmisSezonlar.length > 0 && (
          <div>
            <h2 className="font-baslik text-lg text-murekkep mb-3">Geçmiş Kahinler</h2>
            <ul className="space-y-2">
              {gecmisSezonlar.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
                  <span className="text-sm text-murekkep"><SimgeliMetin metin={s.ad} /></span>
                  <span className="flex items-center gap-1 text-sm text-kraft"><OscarHeykelIkon boyut={14} /> {s.kahinAdi}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }

  const gun = gunSayisi(sezon.torenTarihi)
  const tumKategoriliAdaylar = kategoriler.map((k) => {
    const ka = adaylar.filter((a) => a.kategoriId === k.id).sort((a, b) => a.sira - b.sira)
    return { ...k, adaylar: ka, bolum: kategoriTuru(k, ka) }
  })
  // Altın Küre gibi karışık törenlerde iki bölüm: 🎬 Sinema / 📺 Dizi & TV
  const bolumSayisi = { film: tumKategoriliAdaylar.filter((k) => k.bolum === 'film').length, dizi: tumKategoriliAdaylar.filter((k) => k.bolum === 'dizi').length }
  const karisik = bolumSayisi.film > 0 && bolumSayisi.dizi > 0
  const kategoriliAdaylar = karisik ? tumKategoriliAdaylar.filter((k) => k.bolum === bolum) : tumKategoriliAdaylar
  const onarilacaklar = tumKategoriliAdaylar.filter((k) => k.bolum === 'dizi').flatMap((k) => k.adaylar.filter((a) => a.tur !== 'dizi' && a.filmBasligi && !a.turOnaylandi))

  const kendiTahminlerim = {} // kategoriId -> adayId
  const dusenTahminlerim = {} // kategoriId -> true (tahmin ettiğin aday listeden çıktı)
  if (kullanici) {
    // Listeden çıkarılmış bir adaya verilmiş tahmin sayılmaz (Listeyi Güncelle sonrası).
    const adayVar = new Set(adaylar.map((a) => a.id))
    tahminler
      .filter((t) => t.kullaniciId === kullanici.uid)
      .forEach((t) => {
        if (adayVar.has(t.adayId)) kendiTahminlerim[t.kategoriId] = t.adayId
        else dusenTahminlerim[t.kategoriId] = true
      })
  }
  const tahminVerilenKategoriSayisi = Object.keys(kendiTahminlerim).length
  const skorTablosu = sezon.kilitli ? skorTablosuHesapla(kategoriler, tahminler) : []
  const tumuSonuclandiMi = kategoriler.length > 0 && kategoriler.every((k) => k.kazananAdayId)

  return (
    <div>
      <Link to={ustSayfaLinki} className="mb-2 inline-block text-xs text-kraft hover:text-deniz">
        {ustSayfaEtiketi}
      </Link>
      <h1 className="font-baslik text-2xl text-murekkep mb-1 flex items-center gap-2"><OscarHeykelIkon boyut={22} /> {baslik}</h1>
      {sezonDuzenleAcik ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            await sezonDuzenle(sezon.id, { ad: sezonDuzenleAdi, torenTarihi: sezonDuzenleTarihi })
            setSezon((s) => ({ ...s, ad: sezonDuzenleAdi, torenTarihi: sezonDuzenleTarihi }))
            setSezonDuzenleAcik(false)
          }}
          className="mb-4 flex flex-wrap items-end gap-2 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi"
        >
          <div>
            <label className="block text-[10px] text-kraft">Sezon Adı</label>
            <input
              type="text"
              value={sezonDuzenleAdi}
              onChange={(e) => setSezonDuzenleAdi(e.target.value)}
              className="rounded-sm bg-kagit px-2 py-1 text-xs text-murekkep ring-1 ring-cizgi"
            />
          </div>
          <div>
            <label className="block text-[10px] text-kraft">Tören Tarihi</label>
            <input
              type="date"
              value={sezonDuzenleTarihi}
              onChange={(e) => setSezonDuzenleTarihi(e.target.value)}
              className="rounded-sm bg-kagit px-2 py-1 text-xs text-murekkep ring-1 ring-cizgi"
            />
          </div>
          <button type="submit" className="rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit">
            Kaydet
          </button>
          <button type="button" onClick={() => setSezonDuzenleAcik(false)} className="text-xs text-kraft hover:text-murekkep">
            Vazgeç
          </button>
        </form>
      ) : (
        <p className="mb-1 flex items-center gap-2 text-sm text-kraft">
          <SimgeliMetin metin={sezon.ad} />
          {kullanici && (
            <button
              onClick={() => {
                setSezonDuzenleAdi(sezon.ad)
                setSezonDuzenleTarihi(sezon.torenTarihi || '')
                setSezonDuzenleAcik(true)
              }}
              className="text-[11px] text-deniz hover:underline"
            >
              <SinemaIkon ad="kalem" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Düzenle
            </button>
          )}
        </p>
      )}
      {gun != null && (
        <p className="mb-4 text-sm text-kraft">
          {gun > 0 ? `Törene ${gun} gün kaldı` : gun === 0 ? 'Tören bugün! 🎬' : 'Tören geçti'} ·{' '}
          {new Date(sezon.torenTarihi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      )}

      <KulupOscarSeridi adaylar={adaylar} />

      <SohbetPaneli konumId={`oscar_${sezon.id}`} baslik={`💬 ${baslik.replace(' Yolculuğu', '')} Sohbeti`} />

      {kategoriler.length > 0 && (
        <div className="mb-6 flex items-center justify-between rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
          <div>
            <p className="text-sm text-murekkep">
              {sezon.kilitli ? '🔒 Tahminler kilitli' : '🔓 Tahminler açık'}
              {kullanici && !sezon.kilitli && (
                <span className="text-kraft">
                  {' '}
                  · sen {tahminVerilenKategoriSayisi}/{kategoriler.length} kategori için tahmin verdin
                </span>
              )}
            </p>
          </div>
          {kullanici && (
            <button
              onClick={kilitlemeDegistir}
              disabled={kilitlemeIsleniyor}
              className="rounded-sm bg-murekkep px-3 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
            >
              {kilitlemeIsleniyor ? '...' : sezon.kilitli ? 'Kilidi Aç' : 'Tahminleri Kilitle'}
            </button>
          )}
        </div>
      )}

      {sezon.kilitli && skorTablosu.length > 0 && (
        <div className="mb-6 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
          <p className="mb-2 text-sm font-medium text-murekkep">📊 Skor Tablosu</p>
          <ol className="space-y-1">
            {skorTablosu.map((k, i) => (
              <li key={k.kullaniciId} className="flex items-center justify-between text-xs">
                <span className="text-murekkep">
                  {i === 0 && <OscarHeykelIkon boyut={12} className='inline-block mr-1' />}
                  {i + 1}. {k.kullaniciId === kullanici?.uid ? 'Sen' : k.kullaniciAdi}
                </span>
                <span className="text-kraft">
                  {k.dogru}/{k.toplam} doğru
                </span>
              </li>
            ))}
          </ol>
          {kullanici && (
            <button
              onClick={sezonuBitirTiklandi}
              disabled={!tumuSonuclandiMi || bitirmeIsleniyor}
              title={!tumuSonuclandiMi ? 'Tüm kategorilerin sonucu girilmeden sezon bitirilemez' : ''}
              className="mt-3 rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
            >
              {bitirmeIsleniyor ? '...' : 'Sezonu Bitir ve Kahini İlan Et'}
            </button>
          )}
        </div>
      )}

      {kullanici && (
        <div className="mb-6 space-y-2">
          <div className="flex gap-2">
            <form onSubmit={kategoriEkleTiklandi} className="flex flex-1 max-w-sm gap-2">
              <input
                type="text"
                value={yeniKategoriAdi}
                onChange={(e) => setYeniKategoriAdi(e.target.value)}
                placeholder="Yeni kategori adı (ör. En İyi Film)"
                className="flex-1 rounded-sm bg-kagitKoyu px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
              />
              <button type="submit" className="rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit">
                + Kategori Ekle
              </button>
            </form>
            <button
              onClick={() => setTopluAcik((a) => !a)}
              className="rounded-sm bg-kagitKoyu px-3 py-1.5 font-govde text-xs text-kraft ring-1 ring-cizgi"
            >
              <SinemaIkon ad="senaryo" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Toplu Ekle
            </button>
            {kategoriler.length > 0 && (
              <button
                onClick={() => setGuncelleAcik((a) => !a)}
                className="rounded-sm bg-deniz px-3 py-1.5 font-govde text-xs text-kagit"
                title="Güncel tahmin listesini yapıştır; kalanlar korunur, yeniler eklenir, düşenler çıkar"
              >
                <SinemaIkon ad="yenile" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Listeyi Güncelle
              </button>
            )}
            <button
              onClick={() => setWikidataAcik((a) => !a)}
              className="rounded-sm bg-kagitKoyu px-3 py-1.5 font-govde text-xs text-kraft ring-1 ring-cizgi"
            >
              <SinemaIkon ad="baglanti" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Wikidata'dan Çek
            </button>
          </div>

          {guncelleAcik && (
            <OscarListeGuncelle
              sezon={sezon}
              kategoriler={kategoriler}
              adaylar={adaylar}
              tahminler={tahminler}
              tur={torenTuru === 'emmy' ? 'dizi' : 'film'}
              onBitti={hepsiniYukle}
            />
          )}

          {wikidataAcik && (
            <WikidataIceAktar
              sezonId={sezon.id}
              mevcutKategoriSayisi={kategoriler.length}
              onEklendi={() => {
                setWikidataAcik(false)
                hepsiniYukle()
              }}
            />
          )}

          {topluBulunamayanlar.length > 0 && (
            <div className="mt-2 rounded-sm bg-kagit p-2 text-[11px] text-muhur ring-1 ring-muhur/40">
              <p className="mb-1 font-bold">⚠ TMDB'de eşleşmeyenler ({topluBulunamayanlar.length}) — elle ekleyebilirsin:</p>
              <ul className="list-disc pl-4">
                {topluBulunamayanlar.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              <button type="button" onClick={() => setTopluBulunamayanlar([])} className="mt-1 text-kraft hover:underline">
                Kapat
              </button>
            </div>
          )}

          {topluAcik && (
            <div className="max-w-xl space-y-2 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
              <p className="text-xs text-kraft">
                Bir tahmin sitesinden (ya da Wikipedia'daki resmi aday listesinden) kopyaladığın listeyi yapıştır. Format: her
                kategori ayrı bir blok (aralarında boş satır). "Kişi Birincil" kapalıyken satırlar <code>Film/Dizi Adı</code>{' '}
                (sade) ya da <code>Film Adı | Kişi Adı</code> (eser birincil, kişi etiket) olabilir — bu modda parantez içi
                ("Hacks (HBO Max)" gibi) kanal adı sayılıp temizlenir. "Kişi Birincil" AÇIKKEN (oyunculuk kategorileri için)
                satırlar <code>Kişi Adı – Film/Dizi Adı</code> ya da <code>Kişi Adı (Film/Dizi Adı)</code> olabilir — bu modda
                parantez içi artık kanal DEĞİL, bağlantılı eser sayılır. İkisi aynı görünüp zıt anlama geldiği için hangi
                modda olduğunu doğru seçmen önemli.
              </p>
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'otomatik', etiket: '🎬📺 Kategoriye göre' },
                  { id: 'film', etiket: '🎬 Hepsi Film' },
                  { id: 'dizi', etiket: '📺 Hepsi Dizi' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTopluFilmDiziTuru(t.id)}
                    className={`rounded-sm px-2 py-1 text-[11px] ${
                      topluFilmDiziTuru === t.id ? 'bg-deniz text-kagit' : 'bg-kagit text-kraft ring-1 ring-cizgi'
                    }`}
                  >
                    <SimgeliMetin metin={t.etiket} />
                  </button>
                ))}
                {[
                  { id: 'otomatik', etiket: '✨ Otomatik', ipucu: 'Oyuncu/yönetmen kategorileri kişi fotoğrafıyla, diğerleri afişle' },
                  { id: 'kisi', etiket: '👤 Hepsi kişi', ipucu: 'Tüm kategoriler kişi fotoğrafıyla' },
                  { id: 'eser', etiket: '🎞 Hepsi eser', ipucu: 'Tüm kategoriler afişle, kişi adı etiket' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    title={m.ipucu}
                    onClick={() => setTopluMod(m.id)}
                    className={`rounded-sm px-2 py-1 text-[11px] ${topluMod === m.id ? 'bg-gise text-kagit' : 'bg-kagit text-kraft ring-1 ring-cizgi'}`}
                  >
                    <SimgeliMetin metin={m.etiket} />
                  </button>
                ))}
              </div>
              <textarea
                value={topluMetin}
                onChange={(e) => setTopluMetin(e.target.value)}
                rows={10}
                disabled={topluCalisiyor}
                placeholder={
                  topluMod === 'kisi'
                    ? 'Drama Dizilerinde En İyi Erkek Oyuncu\nColman Domingo (The Four Seasons)\nSterling K. Brown – Paradise\nHarrison Ford (Shrinking)'
                    : topluFilmDiziTuru === 'dizi'
                      ? 'En İyi Komedi Dizisi\nAbbott Elementary (ABC)\nHacks (HBO Max)\nThe Bear (FX)'
                      : 'En İyi Film\nThe Odyssey\nLa Bola Negra\nWild Horse Nine\n\nEn İyi Yönetmen\nThe Odyssey | Christopher Nolan\nLa Bola Negra | Javier Ambrossi'
                }
                className="w-full rounded-sm bg-kagit px-3 py-2 text-xs text-murekkep ring-1 ring-cizgi"
              />
              <p className="text-[11px] leading-snug text-kraft">
                Biçim: boş satırla ayrılmış bloklar, her bloğun ilk satırı kategori adı. Satırlar: <b>Film</b> ya da <b>Film | Kişi</b>.
                ✨ Otomatik modda adında "Oyuncu" ya da "Yönetmen" geçen kategoriler kişi fotoğrafıyla (altında film) eklenir; "Oyuncu
                Kadrosu", senaryo, görüntü, müzik gibi kategoriler film afişiyle, kişi adları etiket olarak eklenir.
              </p>
              {topluCalisiyor && <p className="text-xs text-kraft">{topluIlerleme}</p>}
              <button
                onClick={topluEkleYap}
                disabled={topluCalisiyor || !topluMetin.trim()}
                className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
              >
                {topluCalisiyor ? 'Ekleniyor...' : 'Hepsini Ekle'}
              </button>
            </div>
          )}
        </div>
      )}

      {karisik && (
        <div className="mb-4 flex gap-1">
          {[
            ['film', '🎬 Sinema'],
            ['dizi', '📺 Dizi & TV'],
          ].map(([id, ad]) => {
            const bekleyen = tumKategoriliAdaylar.filter((k) => k.bolum === id && !kendiTahminlerim[k.id]).length
            return (
              <button
                key={id}
                type="button"
                onClick={() => setBolum(id)}
                className={`flex-1 rounded-sm px-3 py-2 text-sm font-semibold ${bolum === id ? 'bg-murekkep text-kagit' : 'bg-kagitKoyu text-kraft ring-1 ring-cizgi hover:text-murekkep'}`}
              >
                <SimgeliMetin metin={ad} /> <span className="font-normal opacity-80">({bolumSayisi[id]})</span>
                {kullanici && !sezon.kilitli && bekleyen > 0 && <span className="ml-1 text-[11px] font-normal opacity-80">· {bekleyen} tahmin bekliyor</span>}
              </button>
            )
          })}
        </div>
      )}

      {kullanici && onarilacaklar.length > 0 && (
        <div className="mb-4 rounded-sm bg-muhur/10 p-2 text-xs text-murekkep ring-1 ring-muhur/30">
          ⚠ Dizi kategorilerinde film olarak eşleşmiş {onarilacaklar.length} aday var (afiş/bağlantı yanlış filme gidiyor olabilir).{' '}
          <button type="button" disabled={!!onarimDurumu && !onarimDurumu.startsWith('✓')} onClick={() => dizileriOnar(onarilacaklar)} className="font-semibold text-deniz hover:underline disabled:opacity-50">
            📺 Dizi olarak yeniden eşleştir
          </button>
        </div>
      )}
      {onarimDurumu && <p className="mb-4 text-xs text-kraft">{onarimDurumu}</p>}

      {kategoriliAdaylar.length === 0 && <p className="text-sm text-kraft">Henüz kategori eklenmedi.</p>}

      <div className="space-y-8">
        {kategoriliAdaylar.map((k) => {
          const kendiTahminim = kendiTahminlerim[k.id]
          const buKategorininTahminleri = tahminler.filter((t) => t.kategoriId === k.id)

          return (
            <div key={k.id}>
              {dusenTahminlerim[k.id] && !kendiTahminim && !sezon.kilitli && (
                <p className="mb-1 rounded-sm bg-muhur/10 px-2 py-1 text-[11px] text-muhur ring-1 ring-muhur/30">
                  ⚠ Bu kategoride tahmin ettiğin aday güncel listeden çıktı — yeniden seçebilirsin.
                </p>
              )}
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-baslik text-lg text-murekkep"><SimgeliMetin metin={k.ad} /></h2>
                <div className="flex items-center gap-2">
                  {sezon.kilitli && !k.kazananAdayId && kullanici && (
                    <span className="flex items-center gap-1 text-[11px] text-kraft"><OscarHeykelIkon boyut={12} /> kazananı işaretlemek için afişe tıkla</span>
                  )}
                  {!sezon.kilitli && kullanici && (
                    <span className="text-[11px] text-kraft">👆 tahmin etmek için afişe tıkla</span>
                  )}
                  {kullanici && (
                    <button
                      onClick={async () => {
                        await kategoriTurunuAyarla(k.id, k.bolum === 'dizi' ? 'film' : 'dizi')
                        hepsiniYukle()
                      }}
                      title="Bu kategoriyi diğer bölüme taşı"
                      className="text-[11px] text-kraft hover:text-deniz"
                    >
                      {k.bolum === 'dizi' ? '→ 🎬 Sinemaya taşı' : '→ 📺 Diziye taşı'}
                    </button>
                  )}
                  {kullanici && (
                    <button onClick={() => kategoriSilTiklandi(k.id)} className="text-[11px] text-kraft hover:text-muhur">
                      Kategoriyi Sil
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {k.adaylar.map((a) => {
                  const buBenimTahminim = kendiTahminim === a.id
                  const buKazanan = k.kazananAdayId === a.id
                  const kisiBazliMi = !!a.kisiTmdbId
                  const gorselUrl = kisiBazliMi ? a.kisiFotoUrl : a.posterUrl
                  const ustBaslik = kisiBazliMi ? a.kisiAdi : a.filmBasligi
                  const altBaslik = kisiBazliMi ? a.filmBasligi : a.kisiAdi
                  const link = kisiBazliMi ? `/kisi/${a.kisiTmdbId}` : `/${a.tur === 'dizi' ? 'dizi' : 'film'}/${a.tmdbId}`
                  return (
                    <div key={a.id} className="group relative">
                      <button
                        type="button"
                        onClick={() => (sezon.kilitli ? sonucSec(k.id, a.id) : tahminSec(k.id, a.id))}
                        disabled={!kullanici}
                        className="block w-full text-left"
                      >
                        <div
                          className={`relative aspect-[2/3] overflow-hidden rounded-sm bg-kagitKoyu ring-2 ${
                            buKazanan ? 'ring-gise' : buBenimTahminim ? 'ring-muhur' : 'ring-cizgi'
                          }`}
                        >
                          {gorselUrl && <img src={gorselUrl} alt={ustBaslik} className="h-full w-full object-cover" />}
                          {buKazanan && (
                            <span className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-gise text-xs">
                              <OscarHeykelIkon boyut={14} />
                            </span>
                          )}
                          {buBenimTahminim && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-muhur text-xs text-kagit">
                              ✓
                            </span>
                          )}
                        </div>
                      </button>
                      <Link to={link} className="mt-1 block truncate text-xs text-murekkep hover:text-deniz hover:underline">
                        {ustBaslik}
                      </Link>
                      {altBaslik &&
                        (kisiBazliMi && a.tmdbId ? (
                          <Link to={`/${a.tur === 'dizi' ? 'dizi' : 'film'}/${a.tmdbId}`} className="truncate text-[11px] text-kraft hover:text-deniz hover:underline block">
                            {altBaslik}
                          </Link>
                        ) : (
                          <p className="truncate text-[11px] text-kraft">{altBaslik}</p>
                        ))}
                      {kullanici && !sezon.kilitli && (
                        <button
                          onClick={() => adaySilTiklandi(a.id)}
                          className="absolute right-1 top-1 rounded-full bg-kagit/90 px-1.5 py-0.5 text-[10px] text-kraft opacity-0 ring-1 ring-cizgi transition-opacity hover:text-muhur group-hover:opacity-100"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>

              {sezon.kilitli && buKategorininTahminleri.length > 0 && (
                <div className="mt-3 rounded-sm bg-kagit p-2 ring-1 ring-cizgi">
                  <p className="mb-1 text-[11px] uppercase tracking-widest text-gise">Tahminler</p>
                  <ul className="space-y-0.5 text-xs text-kraft">
                    {buKategorininTahminleri.map((t) => {
                      const aday = k.adaylar.find((a) => a.id === t.adayId)
                      return (
                        <li key={t.id}>
                          <span className="text-murekkep">{t.kullaniciId === kullanici?.uid ? 'Sen' : t.kullaniciAdi}</span>
                          {' → '}
                          {aday ? (aday.kisiTmdbId ? `${aday.kisiAdi} (${aday.filmBasligi})` : aday.filmBasligi) : '(silinmiş aday)'}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {kullanici && !sezon.kilitli && (
                <>
                  {aciKategoriId === k.id ? (
                    <AdayEkleFormu sezonId={sezon.id} kategori={k} siradakiSira={k.adaylar.length} onEklendi={hepsiniYukle} />
                  ) : (
                    <button onClick={() => setAciKategoriId(k.id)} className="mt-2 text-[11px] text-kraft hover:text-deniz hover:underline">
                      + Aday Ekle
                    </button>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
