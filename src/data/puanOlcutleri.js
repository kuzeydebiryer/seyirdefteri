// 📊 Ölçütlü puanlama — ölçüt tanımları ve tür profilleri (tek kaynak).
// Ölçek: yarımlı 5 yıldız (sitedeki genel puanla aynı). Boş bırakılan ölçüt "uygulanmaz" sayılır.
// Yeni ölçüt eklemek için buraya eklemek yeterli; veritabanı şeması değişmez
// (eserPuanlari belgesindeki `olcutler` haritası: { senaryo: 4, oyunculuk: 4.5, … }).

// Ortak çekirdek (her türde) — sıra formdaki sıradır.
export const CEKIRDEK = [
  { key: 'senaryo', ad: 'Senaryo ve hikâye', kisa: 'Senaryo', aciklama: 'Özgünlük, karakter derinliği, diyalog, olay örgüsünün tutarlılığı' },
  { key: 'yonetmen', ad: 'Yönetmenlik', kisa: 'Yönetmen', aciklama: 'Vizyon, ritim, sahneleri yönetme biçimi' },
  { key: 'oyunculuk', ad: 'Oyunculuk', kisa: 'Oyunculuk', aciklama: 'İnandırıcılık, duygusal aralık, role uyum' },
  { key: 'goruntu', ad: 'Görüntü yönetimi', kisa: 'Görüntü', aciklama: 'Kadraj, ışık, renk, kamera hareketi' },
  { key: 'kurgu', ad: 'Kurgu ve tempo', kisa: 'Kurgu', aciklama: 'Sahne sıralaması, ritim, sürenin hak edilmesi' },
  { key: 'ses', ad: 'Ses ve müzik', kisa: 'Ses/Müzik', aciklama: 'Ses tasarımı, müziğin anlatıya katkısı' },
  { key: 'sanat', ad: 'Sanat yönetimi', kisa: 'Sanat', aciklama: 'Dekor, kostüm, mizansen' },
  { key: 'ozgunluk', ad: 'Özgünlük ve etki', kisa: 'Etki', aciklama: 'Konunun ve temanın izleyicide bıraktığı iz' },
]

// Siteye özel (her filmde, formun sonunda).
export const SITE = [
  { key: 'keyif', ad: 'Keyif', kisa: 'Keyif', aciklama: 'Teknik olarak vasat olsa da sevdim mi?' },
  { key: 'tartisma', ad: 'Tartışma değeri', kisa: 'Tartışma', aciklama: 'Kulüpte konuşmaya değer mi?' },
  { key: 'tekrarIzlenebilirlik', ad: 'Tekrar izlenebilirlik', kisa: 'Tekrar', aciklama: 'Yıllar sonra yeniden izler miyim, her izleyişte yeni bir şey verir mi?' },
]

// Türe özgü ölçüt havuzu (aynı ölçüt birden çok türde kullanılabilir).
export const TUR_OLCUTLERI = {
  karakterDerinligi: { ad: 'Karakter derinliği', kisa: 'Karakter', aciklama: 'Karakterlerin iç dünyası, dönüşümü, çelişkileri' },
  duygusalEtki: { ad: 'Duygusal etki', kisa: 'Duygu', aciklama: 'Film beni ne kadar etkiledi, iz bıraktı mı?' },
  diyalog: { ad: 'Diyalog', kisa: 'Diyalog', aciklama: 'Repliklerin doğallığı ve anlam yükü' },
  mizah: { ad: 'Mizah isabeti', kisa: 'Mizah', aciklama: 'Espriler yerine oturuyor mu, güldürüyor mu?' },
  zamanlama: { ad: 'Komik zamanlama', kisa: 'Zamanlama', aciklama: 'Tempo, duraklama ve sürprizin ayarı' },
  tekrarIzlenebilirlik: { ad: 'Tekrar izlenebilirlik', kisa: 'Tekrar', aciklama: 'Yeniden izlemek ister miyim?' },
  atmosfer: { ad: 'Atmosfer', kisa: 'Atmosfer', aciklama: 'Ortam, hava ve tedirginlik duygusu' },
  gerilim: { ad: 'Gerilim kurma', kisa: 'Gerilim', aciklama: 'Merak ve gerilimin adım adım örülmesi' },
  korkuEtkisi: { ad: 'Korku etkisi', kisa: 'Korku', aciklama: 'Ürkütmeyi ucuz numaralara başvurmadan başarıyor mu?' },
  dunyaKurgusu: { ad: 'Dünya kurgusu', kisa: 'Dünya', aciklama: 'Kurgusal dünyanın kuralları ve inandırıcılığı' },
  gorselEfekt: { ad: 'Görsel efekt', kisa: 'Efekt', aciklama: 'Efektlerin kalitesi ve anlatıya hizmeti' },
  fikirOzgunlugu: { ad: 'Fikir özgünlüğü', kisa: 'Fikir', aciklama: 'Temel fikir yeni ve düşündürücü mü?' },
  koreografi: { ad: 'Sahne koreografisi', kisa: 'Koreografi', aciklama: 'Aksiyon/dans sahnelerinin kurgusu ve okunabilirliği' },
  aksiyonTemposu: { ad: 'Aksiyon temposu', kisa: 'Tempo', aciklama: 'Hız, nefes payı ve kurgu ritmi' },
  uyum: { ad: 'Oyuncu uyumu', kisa: 'Uyum', aciklama: 'Oyuncular arasındaki kimya' },
  duygusalInandiricilik: { ad: 'Duygusal inandırıcılık', kisa: 'İnandırıcılık', aciklama: 'İlişki gerçek ve hissedilir mi?' },
  olayOrgusu: { ad: 'Olay örgüsü kurgusu', kisa: 'Örgü', aciklama: 'Suçun ve soruşturmanın kuruluşu' },
  surprizTutarlilik: { ad: 'Sürpriz ve tutarlılık', kisa: 'Sürpriz', aciklama: 'Kırılmalar şaşırtıcı ama mantıklı mı?' },
  arastirma: { ad: 'Araştırma ve doğruluk', kisa: 'Araştırma', aciklama: 'Bilginin sağlamlığı ve derinliği' },
  anlatiYapisi: { ad: 'Anlatı yapısı', kisa: 'Anlatı', aciklama: 'Malzemenin hangi sırayla, nasıl anlatıldığı' },
  bakisAcisi: { ad: 'Bakış ve tarafsızlık', kisa: 'Bakış', aciklama: 'Konuya yaklaşımı dengeli ve dürüst mü?' },
  arsivKullanimi: { ad: 'Tanık ve arşiv kullanımı', kisa: 'Arşiv', aciklama: 'Röportaj ve arşiv malzemesinin değeri' },
  animasyonKalitesi: { ad: 'Animasyon kalitesi', kisa: 'Animasyon', aciklama: 'Çizim/animasyon işçiliği ve hareket akıcılığı' },
  karakterTasarimi: { ad: 'Karakter tasarımı', kisa: 'Tasarım', aciklama: 'Karakterlerin görsel kimliği ve ifadesi' },
  seslendirme: { ad: 'Seslendirme', kisa: 'Seslendirme', aciklama: 'Seslerin karakterlere uyumu ve oyunculuğu' },
  sarkilar: { ad: 'Şarkılar', kisa: 'Şarkılar', aciklama: 'Şarkıların kalitesi ve akılda kalıcılığı' },
  muzikHikaye: { ad: 'Müziğin hikâyeye bağı', kisa: 'Müzik-hikâye', aciklama: 'Şarkılar hikâyeyi ilerletiyor mu?' },
}

// Tür profilleri: önem sırasına göre eklenecekler + gizlenecek çekirdek ölçütler.
export const TUR_PROFILLERI = {
  dram: { ad: 'Dram', ekle: ['karakterDerinligi', 'duygusalEtki', 'diyalog'], gizle: [] },
  komedi: { ad: 'Komedi', ekle: ['mizah', 'zamanlama'], gizle: [] }, // tekrar izlenebilirlik v337'den beri tüm filmlerde (SITE)
  korkuGerilim: { ad: 'Korku/Gerilim', ekle: ['atmosfer', 'gerilim', 'korkuEtkisi'], gizle: [] },
  bilimkurguFantastik: { ad: 'Bilimkurgu/Fantastik', ekle: ['dunyaKurgusu', 'fikirOzgunlugu', 'gorselEfekt'], gizle: [] },
  aksiyonMacera: { ad: 'Aksiyon/Macera', ekle: ['koreografi', 'aksiyonTemposu', 'gorselEfekt'], gizle: [] },
  romantik: { ad: 'Romantik', ekle: ['uyum', 'duygusalInandiricilik'], gizle: [] },
  suc: { ad: 'Suç/Polisiye', ekle: ['olayOrgusu', 'surprizTutarlilik', 'atmosfer'], gizle: [] },
  belgesel: { ad: 'Belgesel', ekle: ['arastirma', 'anlatiYapisi', 'bakisAcisi', 'arsivKullanimi'], gizle: ['oyunculuk', 'sanat'] },
  // Animasyon bir tür değil üretim biçimi: tür ölçütleriyle birleşir, oyunculuğun yerini seslendirme alır.
  animasyon: { ad: 'Animasyon', ekle: ['animasyonKalitesi', 'seslendirme', 'karakterTasarimi'], gizle: ['oyunculuk'], uretimBicimi: true },
  muzikal: { ad: 'Müzikal', ekle: ['sarkilar', 'koreografi', 'muzikHikaye'], gizle: [] },
}

// TMDB tür adları (tr-TR ve en-US; film ve dizi) → profil.
const TMDB_ESLEME = {
  dram: 'dram', drama: 'dram',
  komedi: 'komedi', comedy: 'komedi',
  korku: 'korkuGerilim', horror: 'korkuGerilim', gerilim: 'korkuGerilim', thriller: 'korkuGerilim', gizem: 'korkuGerilim', mystery: 'korkuGerilim',
  'bilim-kurgu': 'bilimkurguFantastik', 'bilim kurgu': 'bilimkurguFantastik', 'science fiction': 'bilimkurguFantastik', fantastik: 'bilimkurguFantastik', fantasy: 'bilimkurguFantastik', 'bilim kurgu & fantazi': 'bilimkurguFantastik', 'sci-fi & fantasy': 'bilimkurguFantastik',
  aksiyon: 'aksiyonMacera', action: 'aksiyonMacera', macera: 'aksiyonMacera', adventure: 'aksiyonMacera', 'aksiyon & macera': 'aksiyonMacera', 'action & adventure': 'aksiyonMacera', savaş: 'aksiyonMacera', war: 'aksiyonMacera', 'savaş & politik': 'aksiyonMacera', western: 'aksiyonMacera', vahşi: 'aksiyonMacera',
  romantik: 'romantik', romance: 'romantik',
  suç: 'suc', crime: 'suc',
  belgesel: 'belgesel', documentary: 'belgesel',
  animasyon: 'animasyon', animation: 'animasyon',
  müzik: 'muzikal', music: 'muzikal', müzikal: 'muzikal', musical: 'muzikal',
}

export const ENFAZLA_OLCUT = 13 // v337: + tekrar izlenebilirlik (tür ölçütlerine yer kalsın diye 12 → 13)

const tanim = (key) => {
  const c = CEKIRDEK.find((x) => x.key === key) || SITE.find((x) => x.key === key)
  if (c) return c
  const t = TUR_OLCUTLERI[key]
  return t ? { key, ...t } : null
}

// "Gerilim, Dram, Suç" ya da ['Gerilim','Dram'] → ['korkuGerilim','dram','suc'] (tekrarsız, sırayla)
export function turProfilleri(turler) {
  const liste = Array.isArray(turler) ? turler : String(turler || '').split(',')
  const sonuc = []
  liste
    .map((t) => t.trim().toLocaleLowerCase('tr-TR'))
    .forEach((t) => {
      const p = TMDB_ESLEME[t]
      if (p && !sonuc.includes(p)) sonuc.push(p)
    })
  return sonuc
}

// Filmin ölçüt listesi: çekirdek (gizlenenler hariç) + ilk 2 türün (ve varsa animasyonun) ölçütleri
// + keyif/tartışma/tekrar; toplam en çok 13. Dönen her öğe: { key, ad, kisa, aciklama, grup }.
export function olcutleriKur(turler) {
  const profiller = turProfilleri(turler)
  const anim = profiller.includes('animasyon')
  const secilen = [...(anim ? ['animasyon'] : []), ...profiller.filter((p) => p !== 'animasyon').slice(0, 2)]
  const gizle = new Set(secilen.flatMap((p) => TUR_PROFILLERI[p].gizle))
  const cekirdek = CEKIRDEK.filter((c) => !gizle.has(c.key)).map((c) => ({ ...c, grup: 'cekirdek' }))
  const yer = ENFAZLA_OLCUT - cekirdek.length - SITE.length
  const ekler = []
  // Turlar hâlinde: her profilden önce 1., sonra 2., sonra 3. ölçüt — tek tür baskın olmasın.
  for (let tur = 0; tur < 4 && ekler.length < yer; tur++) {
    for (const p of secilen) {
      const k = TUR_PROFILLERI[p].ekle[tur]
      if (k && !ekler.some((e) => e.key === k) && ekler.length < yer) ekler.push({ ...tanim(k), grup: p })
    }
  }
  return [...cekirdek, ...ekler, ...SITE.map((s) => ({ ...s, grup: 'site' }))]
}

// Mobilde önce gösterilen 4 ölçüt: senaryo, yönetmen, (oyunculuk | onun yerine geçen), ilk tür ölçütü.
export function oneCikanOlcutler(olcutler) {
  const anahtarlar = ['senaryo', 'yonetmen']
  const oyuncu = olcutler.find((o) => o.key === 'oyunculuk') ? 'oyunculuk' : olcutler.find((o) => o.grup !== 'cekirdek' && o.grup !== 'site')?.key
  if (oyuncu) anahtarlar.push(oyuncu)
  const ilkTur = olcutler.find((o) => o.grup !== 'cekirdek' && o.grup !== 'site' && !anahtarlar.includes(o.key))
  if (ilkTur) anahtarlar.push(ilkTur.key)
  return anahtarlar
}

export function olcutOrtalamasi(olcutler) {
  const d = Object.values(olcutler || {}).filter((x) => typeof x === 'number')
  return d.length ? Math.round((d.reduce((t, x) => t + x, 0) / d.length) * 100) / 100 : null
}

export const olcutAdi = (key) => tanim(key)?.ad || key
export const olcutKisaAdi = (key) => tanim(key)?.kisa || key

// Kulüp üyelerinin ölçüt puanlarından ortalama ve ayrışma (standart sapma).
// puanlar: [{ olcutler: {…} }] → { ortalama: {key: n}, ayrisma: [{ key, sapma, enAz, enCok, sayi }] (büyükten küçüğe) }
export function kulupOlcutIstatistigi(puanlar) {
  const toplu = new Map()
  puanlar.forEach((p) =>
    Object.entries(p.olcutler || {}).forEach(([k, v]) => {
      if (typeof v !== 'number') return
      if (!toplu.has(k)) toplu.set(k, [])
      toplu.get(k).push(v)
    })
  )
  const ortalama = {}
  const ayrisma = []
  toplu.forEach((d, k) => {
    const ort = d.reduce((t, x) => t + x, 0) / d.length
    ortalama[k] = Math.round(ort * 100) / 100
    if (d.length >= 2) {
      const sapma = Math.sqrt(d.reduce((t, x) => t + (x - ort) ** 2, 0) / d.length)
      ayrisma.push({ key: k, sapma: Math.round(sapma * 100) / 100, enAz: Math.min(...d), enCok: Math.max(...d), sayi: d.length })
    }
  })
  ayrisma.sort((a, b) => b.sapma - a.sapma)
  return { ortalama, ayrisma }
}
