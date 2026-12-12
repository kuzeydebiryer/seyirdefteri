// 📋 Yapıştırılan dağınık metinden kitap ayıklama (v358.2)
// Kaynak: yayınevinin duyuru metni, bülten, ya da bir kitapçının "yeni çıkanlar"
// sayfasının olduğu gibi kopyalanmış hâli (fiyatlar, "Sepete Ekle", puanlar…).
// Çıktı: Google'da aranacak temiz satırlar — ISBN ya da "Başlık - Yazar".
//
// Sezgiler:
//  1) Metnin herhangi bir yerindeki geçerli ISBN-13/10'lar (kontrol hanesi doğrulanır).
//  2) Gürültü satırları atılır: fiyat, indirim, sepet/kargo/stok, puan/yorum, URL,
//     tarih, sayfa sayısı, yayınevi adı satırları, çok kısa/çok uzun satırlar.
//  3) "Başlık - Yazar" / "Başlık, Yazar" / "Yazar: X" kalıpları tanınır.
//  4) Kitapçı sayfası düzeni (başlık satırı + hemen altında yazar adı) birleştirilir.

const GURULTU = [
  /₺|\bTL\b|\btl\b|\d+[.,]\d{2}\s*(₺|TL)?$/,
  /%\s*\d+|\d+\s*%/,
  /sepet|satın al|kargo|stok|indirim|kampanya|ücretsiz|fiyat|favori|incele|önizle|hemen al|tükendi|ön sipariş|ön satış/i,
  /\bpuan\b|yorum|değerlendirme|★|☆|\(\d+\)$/i,
  /https?:\/\/|www\./i,
  /^\d{1,2}[./]\d{1,2}[./]\d{2,4}$|^\d{4}$/,
  /\bsayfa\b|\bsf\.?\b|\bcilt\b|ebat|kapak türü|kağıt cinsi|baskı\s*:/i,
  /^(yeni çıkanlar|çok satanlar|tümünü gör|devamını oku|daha fazla|filtrele|sırala|kategoriler?|ana sayfa)$/i,
]
const YAYINEVI_SATIRI = /(yayınları|yayınevi|yayıncılık|yayinlari|yayinevi|yayincilik|kitap(ları)?|publishing|press)\s*$/i
const YAZAR_ETIKETI = /^(yazar|yazan|yazarı|author)\s*[:：]\s*/i
const CEVIRMEN_ETIKETI = /^(çevirmen|çeviren|çeviri|editör|resimleyen|hazırlayan)\s*[:：]/i
const AYRAC = /\s+[-–—|]\s+/

function isbnGecerli(rakamlar) {
  if (rakamlar.length === 13) {
    const t = [...rakamlar].slice(0, 12).reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0)
    return (10 - (t % 10)) % 10 === Number(rakamlar[12])
  }
  if (rakamlar.length === 10) {
    const t = [...rakamlar].reduce((s, c, i) => s + (c === 'X' || c === 'x' ? 10 : Number(c)) * (10 - i), 0)
    return t % 11 === 0
  }
  return false
}

export function isbnleriBul(metin) {
  const bulunan = []
  for (const m of metin.matchAll(/(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]/g)) {
    const r = m[0].replace(/[-\s]/g, '')
    if ((r.length === 13 || r.length === 10) && isbnGecerli(r) && !bulunan.includes(r)) bulunan.push(r)
  }
  return bulunan
}

// Bir satır kişi adına benziyor mu? (2–4 kelime, her biri büyük harfle başlıyor, rakam yok)
function kisiAdiMi(s) {
  const kelimeler = s.split(/\s+/)
  return (
    kelimeler.length >= 2 &&
    kelimeler.length <= 4 &&
    !/\d/.test(s) &&
    s.length <= 40 &&
    kelimeler.every((k) => /^[A-ZÇĞİÖŞÜÂÎÛ][a-zçğıöşüâîû.'’-]*$/.test(k) || /^[A-ZÇĞİÖŞÜ]\.$/.test(k))
  )
}

function gurultuMu(s) {
  if (s.length < 2 || s.length > 120) return true
  if (/^[\d\s.,:;/-]+$/.test(s)) return true
  return GURULTU.some((r) => r.test(s))
}

export function kitapMetniAyikla(metin, enFazla = 40) {
  const isbnler = isbnleriBul(metin)
  const satirlar = metin
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(\d+[.)]|[•·*▪►-])\s+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const cikti = []
  let sonEklenenSatir = -1 // cikti'ye en son hangi satır indeksinden eklendi
  const ekle = (metin, i) => {
    cikti.push(metin)
    sonEklenenSatir = i
  }
  const sonundaYazarYok = () => cikti.length && !AYRAC.test(cikti[cikti.length - 1])

  for (let i = 0; i < satirlar.length; i++) {
    const s = satirlar[i]
    if (/isbn/i.test(s) || isbnleriBul(s).length || CEVIRMEN_ETIKETI.test(s)) continue
    if (gurultuMu(s) || YAYINEVI_SATIRI.test(s)) continue
    if (/:$/.test(s) || s.split(/\s+/).length > 10) continue // "Yeni kitaplarımız:" gibi giriş cümleleri
    if (YAZAR_ETIKETI.test(s)) {
      // "Yazar: X" → hemen önceki başlığa ekle
      if (sonundaYazarYok() && sonEklenenSatir >= i - 2) cikti[cikti.length - 1] += ` - ${s.replace(YAZAR_ETIKETI, '').trim()}`
      continue
    }
    if (AYRAC.test(s)) {
      const [baslik, yazar] = s.split(AYRAC)
      if (baslik && !gurultuMu(baslik)) ekle(yazar && !gurultuMu(yazar) ? `${baslik} - ${yazar}` : baslik, i)
      continue
    }
    const virgullu = s.match(/^(.{2,}),\s*([^,]+)$/)
    if (virgullu && kisiAdiMi(virgullu[2].trim())) {
      ekle(`${virgullu[1].trim()} - ${virgullu[2].trim()}`, i)
      continue
    }
    // Kitapçı düzeni: başlık satırı + hemen altında yazar adı
    const sonraki = satirlar[i + 1]
    if (sonraki && kisiAdiMi(sonraki) && !gurultuMu(sonraki)) {
      ekle(`${s} - ${sonraki}`, i + 1)
      i++
      continue
    }
    // Tek başına isim: hemen önceki başlığın yazarı olabilir; değilse başlık sayılır
    if (kisiAdiMi(s) && sonundaYazarYok() && sonEklenenSatir === i - 1) {
      cikti[cikti.length - 1] += ` - ${s}`
      sonEklenenSatir = i
      continue
    }
    ekle(s, i)
  }

  // Aynı satırları tekilleştir (büyük/küçük harf duyarsız)
  const gorulen = new Set()
  const temiz = cikti.filter((s) => {
    const k = s.toLocaleLowerCase('tr-TR')
    if (gorulen.has(k)) return false
    gorulen.add(k)
    return true
  })
  return [...isbnler, ...temiz].slice(0, enFazla)
}
