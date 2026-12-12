import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase.js'
import { kitapAramaSonucundanKaydet } from './kitapKatalog.js'
import { isbnIleMevcutKitabiBul } from './kitapIsbnEslestir.js'
import { aksansizKucultulmus } from './metinNormallestir.js'
import { tavsiyeEkle } from './tavsiye.js'
import { onbellekli, SAAT } from './sureliOnbellek.js'

// 📚 Yeni Çıkan Kitaplar (v358) — elle + pratik ekleme yardımcıları.
// Kayıtlar tavsiye altyapısını kullanır: yeniCikanKitaplar/{otoId}
//   { tur:'kitap', disId, baslik, alt(yazar), posterUrl, not, ekleyenId, ekleyenAdi, tarih }
// disId, dahili kitap kataloğundaki kanonik kimliktir (aynı ISBN'li kitap iki kez
// kaydedilmesin diye kitapAramaSonucundanKaydet üzerinden geçer).

export const KOLEKSIYON = 'yeniCikanKitaplar'
const ANAHTAR = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY
const anahtarParcasi = ANAHTAR ? `&key=${ANAHTAR}` : ''

async function googleAra(q, ekler = '') {
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&printType=books${ekler}${anahtarParcasi}`)
  if (!res.ok) throw new Error(`Google Books ${res.status}`)
  const data = await res.json()
  return data.items || []
}

export const kapakUrl = (item) => (item?.volumeInfo?.imageLinks?.thumbnail || item?.volumeInfo?.imageLinks?.smallThumbnail || '').replace('http://', 'https://')
export const yazarlar = (item) => (item?.volumeInfo?.authors || []).join(', ')

// Yapıştırılan listenin tek satırını çözer: ISBN, "Başlık - Yazar" ya da yalnızca başlık.
// Dönen: { satir, adaylar: [googleItem…] } — ilk aday varsayılan seçimdir.
export async function satiriCoz(satir) {
  const temiz = satir.replace(/^\s*[\d]+[.)]\s+/, '').replace(/[•·*]/g, ' ').trim()
  const isbn = temiz.replace(/[-\s]/g, '').match(/^(97[89]\d{10}|\d{9}[\dXx])$/)?.[0]
  let adaylar = []
  if (isbn) {
    adaylar = await googleAra(`isbn:${isbn}`, '&maxResults=3')
  } else {
    const [baslik, yazar] = temiz.split(/\s+[-–—|/]\s+|\s*\t\s*/).map((s) => s?.trim())
    const sorgu = yazar ? `intitle:"${baslik}" inauthor:"${yazar}"` : `intitle:"${baslik}"`
    adaylar = await googleAra(sorgu, '&maxResults=5&langRestrict=tr')
    if (!adaylar.length) adaylar = await googleAra(`${baslik} ${yazar || ''}`.trim(), '&maxResults=5')
  }
  // Kapaklı ve en yeni basım öne
  adaylar.sort((a, b) => (kapakUrl(b) ? 1 : 0) - (kapakUrl(a) ? 1 : 0) || (b.volumeInfo?.publishedDate || '').localeCompare(a.volumeInfo?.publishedDate || ''))
  return { satir: temiz, adaylar }
}

// Google sonucunu kataloğa (kanonik kimlikle) kaydedip yeni çıkanlara ekler.
export async function yeniCikanaEkle(item, kullanici) {
  const kayit = await kitapAramaSonucundanKaydet(item)
  await tavsiyeEkle({
    tur: 'kitap',
    disId: kayit.id,
    baslik: kayit.baslik || item.volumeInfo?.title || '',
    alt: kayit.yazar || yazarlar(item),
    posterUrl: kayit.posterUrl || kapakUrl(item),
    sayfa: kayit.sayfaSayisi || item.volumeInfo?.pageCount || null,
    not: '',
    kullanici,
    koleksiyon: KOLEKSIYON,
  })
  return kayit.id
}

// ---- 📚 Bookinton "Yeni Çıkanlar" (v358.3) ----
// Cloud Function (bookintonYeniCikanlar) sitenin REST API'sinden listeyi, kitap
// sayfasındaki Künye'den yazar/yayınevi/ISBN'i getirir (her sayfa bir kez okunur).
const bookintonCagir = httpsCallable(functions, 'bookintonYeniCikanlar')
export async function bookintonAdaylari(sayfa = 1) {
  const sonuc = await bookintonCagir({ sayfa })
  return sonuc.data.kitaplar || []
}

// Bookinton adayını kataloğa (kanonik kimlikle) kaydedip yeni çıkanlara ekler:
//  1) aynı ISBN katalogda varsa onu kullan, 2) Google'da ISBN ile bulunursa onu,
//  3) yoksa Bookinton künyesinden yeni katalog kaydı (tr_{isbn}) oluştur.
export async function bookintondanKatalogaKaydet(b) {
  let kayit = b.isbn ? await isbnIleMevcutKitabiBul(b.isbn) : null
  if (!kayit && b.isbn) {
    try {
      const [item] = await googleAra(`isbn:${b.isbn}`, '&maxResults=1')
      if (item) kayit = await kitapAramaSonucundanKaydet(item)
    } catch {
      // Google'da yoksa Bookinton künyesiyle devam
    }
  }
  if (!kayit) {
    const id = b.isbn ? `tr_${b.isbn}` : `bk_${b.bookintonId}`
    const ref = doc(db, 'kitaplar', id)
    const onceki = await getDoc(ref)
    if (onceki.exists()) {
      kayit = { id, ...onceki.data() }
    } else {
      const veri = {
        baslik: b.baslik,
        baslikNormalize: aksansizKucultulmus(b.baslik),
        yazar: b.yazar || '',
        yazarNormalize: aksansizKucultulmus(b.yazar || ''),
        yayinevi: b.yayinevi || '',
        isbn13: b.isbn?.length === 13 ? b.isbn : '',
        isbn10: b.isbn?.length === 10 ? b.isbn : '',
        yil: (b.baski?.match(/\d{4}/) || [b.tarih?.slice(0, 4) || ''])[0],
        sayfaSayisi: b.sayfa || null,
        turler: '',
        ozet: '',
        posterUrl: b.kapak || '',
        dbPuan: null,
        kaynakUrl: b.link || '',
        kaynaklar: { bookinton: true },
        dogrulanmis: true,
        olusturulmaTarihi: serverTimestamp(),
        sonGuncellemeTarihi: serverTimestamp(),
      }
      await setDoc(ref, veri)
      kayit = { id, ...veri }
    }
  }
  return kayit
}

export async function bookintondanEkle(b, kullanici) {
  const kayit = await bookintondanKatalogaKaydet(b)
  await tavsiyeEkle({
    tur: 'kitap',
    disId: kayit.id,
    baslik: kayit.baslik || b.baslik,
    alt: kayit.yazar || b.yazar || '',
    posterUrl: kayit.posterUrl || b.kapak || '',
    sayfa: b.sayfa || kayit.sayfaSayisi || null,
    not: '',
    kullanici,
    koleksiyon: KOLEKSIYON,
  })
  return kayit.id
}

// ---- 📈 Çok Satanlar & 📝 Kitap Öneri Listeleri (v358.4) ----
// Sunucu 12 saat, istemci 6 saat önbellekler.
const listeCagir = httpsCallable(functions, 'bookintonListeler')
export function bookintonListesi(tur) {
  // 'coksatan' | 'oneri' | 'oneriDetay_<yazıId>' (v358.5: listedeki kitaplar)
  const [ad, id] = tur.split('_')
  return onbellekli('bookintonListe', tur, 6 * SAAT, async () => (await listeCagir(id ? { tur: ad, id: Number(id) } : { tur })).data)
}

// Başlık + yazarla kitabı sitenin kataloğunda bul/oluştur → katalog kimliği (yoksa null)
export async function kitabiKatalogdaBul(baslik, yazar) {
  const { adaylar } = await satiriCoz(yazar ? `${baslik} - ${yazar}` : baslik)
  if (!adaylar[0]) return null
  const kayit = await kitapAramaSonucundanKaydet(adaylar[0])
  return kayit.id
}

// "Bir Çırpıda" süzgeci aralıkları (Bookinton'daki gibi)
export const CIRPI_ARALIKLARI = [
  { k: 'hepsi', ad: 'Tümü' },
  { k: '0-200', ad: '≤200 sf', min: 0, max: 200 },
  { k: '0-100', ad: '≤100 sf', min: 0, max: 100 },
  { k: '101-200', ad: '101–200', min: 101, max: 200 },
  { k: '201-300', ad: '201–300', min: 201, max: 300 },
  { k: '301-400', ad: '301–400', min: 301, max: 400 },
]
export const araliktaMi = (t, aralik) => !aralik?.max || (t.sayfa && t.sayfa >= aralik.min && t.sayfa <= aralik.max)

// Raf düzenleyicisindeki kitap araması (v358.5)
export async function kitapAra(sorgu) {
  if (sorgu.trim().length < 2) return []
  return googleAra(sorgu.trim(), '&maxResults=8&langRestrict=tr')
}
