import { kitapAramaSonucundanKaydet } from './kitapKatalog.js'
import { tavsiyeEkle } from './tavsiye.js'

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
    not: '',
    kullanici,
    koleksiyon: KOLEKSIYON,
  })
  return kayit.id
}
