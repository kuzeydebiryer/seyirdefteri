import { canliKataloktaBaslikIleAra, kitapAramaSonucundanKaydet, kitapIcVeriTabanindaAra } from './kitapKatalog.js'
import { turkceKitaptanKaydet } from './turkceKitapVeriTabani.js'

// 🔎 Birleşik kitap araması (v358.8)
// Sitenin kendi kataloğu (elle eklenen, Bookinton'dan gelen, zenginleştirilmiş kayıtlar)
// + 67 bin kitaplık Türkçe veri seti + Google Books. Önceden haber, tavsiye ve raf
// formları yalnızca Google'a soruyordu: elle eklenen kitaplar bulunamıyordu.
// Sonuçlar Google Books biçiminde döner ({ id, volumeInfo }) — mevcut formlar
// değişmeden gösterebilsin diye. İç kayıtlar `_ic` alanını taşır.
const ANAHTAR = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY

function googleBicimine(k) {
  return {
    id: k.id,
    _ic: k,
    volumeInfo: {
      title: k.baslik || '',
      authors: k.yazar ? [k.yazar] : [],
      publishedDate: String(k.yil || ''),
      publisher: k.yayinevi || '',
      ...(k.posterUrl ? { imageLinks: { thumbnail: k.posterUrl } } : {}),
    },
  }
}

export async function kitapAraBirlesik(sorgu, { googleSayisi = 10, icSayisi = 8, statikDahil = true } = {}) {
  const q = sorgu?.trim()
  if (!q) return []
  const anahtar = ANAHTAR ? `&key=${ANAHTAR}` : ''
  const [ic, google] = await Promise.all([
    (statikDahil ? kitapIcVeriTabanindaAra(q, icSayisi) : canliKataloktaBaslikIleAra(q, icSayisi)).catch(() => []),
    fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${googleSayisi}${anahtar}`)
      .then((r) => r.json())
      .then((d) => d.items || [])
      .catch(() => []),
  ])
  // Canlı katalog kayıtları (gerçek sayfası olanlar) önce, sonra statik veri seti, sonra Google
  const canli = ic.filter((k) => k.indeks == null)
  const statik = ic.filter((k) => k.indeks != null)
  const icIdler = new Set(canli.map((k) => k.id))
  return [...canli.map(googleBicimine), ...statik.map(googleBicimine), ...google.filter((g) => !icIdler.has(g.id))]
}

// Seçilen sonucu kalıcı katalog kaydına çevirir → { id, baslik, yazar, posterUrl, … }
export async function secilenKitabiKaydet(item) {
  if (item._ic) return item._ic.indeks != null ? turkceKitaptanKaydet(item._ic) : item._ic
  return kitapAramaSonucundanKaydet(item)
}
