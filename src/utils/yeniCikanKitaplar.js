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

// Yayınevi önerileri için varsayılan liste; kullanıcı kendi listesini bu
// tarayıcıda saklayabilir (yalnızca ekleme yapan kişiyi ilgilendirir).
export const VARSAYILAN_YAYINEVLERI = [
  'Yapı Kredi Yayınları',
  'Türkiye İş Bankası Kültür Yayınları',
  'Can Yayınları',
  'İletişim Yayınları',
  'Everest Yayınları',
  'Doğan Kitap',
  'Metis Yayınları',
  'Sel Yayıncılık',
  'Ayrıntı Yayınları',
  'Timaş Yayınları',
  'Kırmızı Kedi Yayınevi',
  'Alfa Yayınları',
  'Domingo Yayınevi',
  'Jaguar Kitap',
  'Siren Yayınları',
  'Pegasus Yayınları',
  'İthaki Yayınları',
  'Epsilon Yayınevi',
]
const YAYINEVI_ANAHTARI = 'yeniCikanKitaplar_yayinevleri'
export function yayinevleriniOku() {
  try {
    const kayitli = JSON.parse(localStorage.getItem(YAYINEVI_ANAHTARI) || 'null')
    return Array.isArray(kayitli) && kayitli.length ? kayitli : VARSAYILAN_YAYINEVLERI
  } catch {
    return VARSAYILAN_YAYINEVLERI
  }
}
export function yayinevleriniYaz(liste) {
  try {
    localStorage.setItem(YAYINEVI_ANAHTARI, JSON.stringify(liste))
  } catch {
    // tarayıcı depolaması yoksa sorun değil, varsayılan liste kullanılır
  }
}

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

// Takip edilen yayınevlerinin son `gun` gün içinde çıkan kitapları (Google Books).
// Not: Google'ın Türkçe yeni çıkan kapsamı sınırlı — öneri olarak düşünülmeli.
export async function yayineviOnerileri(yayinevleri, gun = 90) {
  const sinir = new Date(Date.now() - gun * 864e5).toISOString().slice(0, 7) // YYYY-MM
  const sonuclar = await Promise.all(
    yayinevleri.map((y) => googleAra(`inpublisher:"${y}"`, '&orderBy=newest&langRestrict=tr&maxResults=20').catch(() => []))
  )
  const gorulen = new Set()
  return sonuclar
    .flat()
    .filter((item) => {
      const tarih = item.volumeInfo?.publishedDate || ''
      // Yalnızca ay bilgisi olan tarihler (YYYY-MM…): sadece yıl yazanlar çok eski baskıları da getiriyor
      if (tarih.length < 7 || tarih.slice(0, 7) < sinir) return false
      if (!kapakUrl(item) || gorulen.has(item.id)) return false
      gorulen.add(item.id)
      return true
    })
    .sort((a, b) => (b.volumeInfo.publishedDate || '').localeCompare(a.volumeInfo.publishedDate || ''))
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
