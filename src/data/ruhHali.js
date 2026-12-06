// 🎭 Ruh hâli etiketleri — StoryGraph'ın kitaplar için yaptığını filme/diziye uyarlıyoruz.
// Analiz: StoryGraph her kitabı 4 eksende etiketletir: ruh hâli (çoklu), tempo, "karakter mi olay mı
// sürüklüyor", ve okurun yükü. Puan "ne kadar iyi"yi söyler; bu etiketler "NE ZAMAN, KİMLE, HANGİ
// RUH HÂLİNDE" izlenir sorusunu cevaplar — iyi bir film de yanlış akşamda yanlış seçimdir.
// Sinemaya uyarlarken bir eksen ekledik: "kimle izlenir" (aile/arkadaş/partner/tek başına).
// Tasarım ilkeleri:
//   • Az ama ayırt edici: 18 ruh hâli, en çok 3 seçim (her şeyi seçmek bilgi taşımaz).
//   • Tek seçimli eksenler (tempo/odak/yük) çoğunluk oyuyla özetlenir.
//   • Doğal dille arama: "bu akşam hafif ve umut veren bir şey" → anahtar kelime sözlüğü.

export const RUHLAR = [
  { key: 'hafif', ad: 'Hafif', ikon: '🎈', kelimeler: ['hafif', 'kafa dinle', 'yormayan', 'yorucu olmayan', 'basit', 'tatlı'] },
  { key: 'sicak', ad: 'İç ısıtan', ikon: '☕', kelimeler: ['iç ısıtan', 'içimi ısıt', 'sıcacık', 'sıcak', 'samimi', 'şefkat'] },
  { key: 'umutVeren', ad: 'Umut veren', ikon: '🌱', kelimeler: ['umut', 'iyi hissettir', 'pozitif', 'olumlu', 'moral'] },
  { key: 'eglenceli', ad: 'Eğlenceli', ikon: '😄', kelimeler: ['eğlenceli', 'komik', 'güldür', 'gül', 'kahkaha', 'neşeli'] },
  { key: 'ilhamVeren', ad: 'İlham veren', ikon: '✨', kelimeler: ['ilham', 'motive', 'gaz ver', 'cesaret'] },
  { key: 'rahatlatici', ad: 'Rahatlatıcı', ikon: '🛋️', kelimeler: ['rahatlat', 'sakin', 'huzur', 'dingin', 'rahat bir'] },
  { key: 'romantik', ad: 'Romantik', ikon: '❤️', kelimeler: ['romantik', 'aşk', 'sevgili'] },
  { key: 'nostaljik', ad: 'Nostaljik', ikon: '📼', kelimeler: ['nostalji', 'eski günler', 'çocukluk'] },
  { key: 'maceraci', ad: 'Maceracı', ikon: '🧭', kelimeler: ['macera', 'serüven', 'aksiyon', 'yolculuk'] },
  { key: 'siirsel', ad: 'Şiirsel', ikon: '🌙', kelimeler: ['şiirsel', 'görsel şölen', 'büyüleyici', 'estetik', 'sanatsal'] },
  { key: 'dusunduren', ad: 'Düşündüren', ikon: '🤔', kelimeler: ['düşündür', 'kafa yor', 'felsefi', 'derin', 'sorgulat'] },
  { key: 'duygusal', ad: 'Duygusal', ikon: '💧', kelimeler: ['duygusal', 'ağlat', 'dokunaklı', 'gözyaşı'] },
  { key: 'huzunlu', ad: 'Hüzünlü', ikon: '🌧️', kelimeler: ['hüzün', 'melankoli', 'buruk', 'acı tatlı'] },
  { key: 'gizemli', ad: 'Gizemli', ikon: '🗝️', kelimeler: ['gizem', 'merak', 'bulmaca', 'sır', 'polisiye'] },
  { key: 'gerilimli', ad: 'Gerilimli', ikon: '⚡', kelimeler: ['gerilim', 'gergin', 'heyecan', 'nefes kes', 'diken üstü'] },
  { key: 'karanlik', ad: 'Karanlık', ikon: '🌑', kelimeler: ['karanlık', 'kasvet', 'ağır bir', 'sert'] },
  { key: 'korkutucu', ad: 'Korkutucu', ikon: '👻', kelimeler: ['korku', 'korkut', 'ürpert'] },
  { key: 'rahatsizEdici', ad: 'Rahatsız edici', ikon: '😶', kelimeler: ['rahatsız', 'tedirgin', 'sarsıcı', 'tuhaf'] },
]
export const EN_FAZLA_RUH = 3

export const TEMPOLAR = [
  { key: 'yavas', ad: 'Yavaş', ikon: '🐢', kelimeler: ['yavaş', 'ağır akan', 'sindire sindire'] },
  { key: 'orta', ad: 'Orta', ikon: '🚶', kelimeler: [] },
  { key: 'hizli', ad: 'Hızlı', ikon: '🐇', kelimeler: ['hızlı', 'tempolu', 'akıcı', 'temposu yüksek'] },
]
export const ODAKLAR = [
  { key: 'karakter', ad: 'Karakter odaklı', ikon: '👤', kelimeler: ['karakter'] },
  { key: 'olay', ad: 'Olay odaklı', ikon: '🎯', kelimeler: ['olay', 'hikâye', 'hikaye', 'sürükleyici'] },
  { key: 'atmosfer', ad: 'Atmosfer odaklı', ikon: '🌫️', kelimeler: ['atmosfer', 'hava', 'mood'] },
]
export const YUKLER = [
  { key: 'kolay', ad: 'Kolay izlenir', ikon: '🍿', kelimeler: ['kolay', 'yorgunum', 'yorgun', 'beyin', 'kafa dinle', 'hafif'] },
  { key: 'dikkat', ad: 'Dikkat ister', ikon: '👀', kelimeler: ['dikkat'] },
  { key: 'zorlayici', ad: 'Zorlayıcı', ikon: '🧗', kelimeler: ['zorlayıcı', 'emek iste', 'zor bir', 'zorlu', 'meydan oku'] },
]
export const KIMLER = [
  { key: 'yalniz', ad: 'Tek başına', ikon: '🕯️', kelimeler: ['tek başıma', 'yalnız', 'kendi kendime'] },
  { key: 'arkadas', ad: 'Arkadaşlarla', ikon: '🍻', kelimeler: ['arkadaş', 'kulüp', 'grup', 'ekip'] },
  { key: 'aile', ad: 'Aileyle', ikon: '👨‍👩‍👧', kelimeler: ['aile', 'çocuk', 'annem', 'babam', 'kızım', 'oğlum'] },
  { key: 'partner', ad: 'Partnerle', ikon: '🫶', kelimeler: ['eşimle', 'eşim', 'sevgilim', 'partner', 'ikimiz'] },
]

const bul = (liste, key) => liste.find((x) => x.key === key)
export const ruhBilgi = (key) => bul(RUHLAR, key)
export const etiketBilgi = (key) => bul(RUHLAR, key) || bul(TEMPOLAR, key) || bul(ODAKLAR, key) || bul(YUKLER, key) || bul(KIMLER, key)

// Bir yapımın tüm etiket belgelerinden topluluk özeti.
export function ruhHaliOzeti(belgeler) {
  const kisi = belgeler.length
  if (!kisi) return null
  const say = (alan, cok = false) => {
    const m = {}
    belgeler.forEach((b) => (cok ? b[alan] || [] : b[alan] ? [b[alan]] : []).forEach((k) => (m[k] = (m[k] || 0) + 1)))
    return Object.entries(m)
      .map(([key, sayi]) => ({ key, sayi, oran: sayi / kisi }))
      .sort((a, b) => b.sayi - a.sayi)
  }
  const cogunluk = (alan) => say(alan)[0] || null
  return { kisi, ruhlar: say('ruhlar', true), tempo: cogunluk('tempo'), odak: cogunluk('odak'), yuk: cogunluk('yuk'), kimle: say('kimle', true) }
}

// "Bu akşam hafif ve umut veren bir şey, eşimle izleyeceğiz" → istek
export function istegiCoz(metin) {
  const m = ` ${String(metin || '').toLocaleLowerCase('tr-TR')} `
  const eslesen = (liste) => liste.filter((x) => x.kelimeler.some((k) => m.includes(k))).map((x) => x.key)
  const ruhlar = eslesen(RUHLAR)
  // "ağır olmasın / karanlık olmasın" gibi olumsuzlar: o etiketi isteme, kaçın
  const kacin = RUHLAR.filter((x) => x.kelimeler.some((k) => new RegExp(`${k}[a-zçğıöşü]*\\s+(olmasın|olmayan|değil|istemiyorum)`).test(m))).map((x) => x.key)
  return {
    ruhlar: ruhlar.filter((k) => !kacin.includes(k)),
    kacin,
    tempo: eslesen(TEMPOLAR)[0] || null,
    odak: eslesen(ODAKLAR)[0] || null,
    yuk: eslesen(YUKLER)[0] || null,
    kimle: eslesen(KIMLER)[0] || null,
  }
}

// Uyum puanı (0–1) ve gerekçeler. İstenen her ruh hâli için "kaç kişi öyle dedi" oranı;
// tempo/odak/yük/kimle eşleşmesi küçük bonus; kaçınılan ruh hâli ceza.
export function uyumPuani(ozet, istek) {
  if (!ozet) return { puan: 0, gerekce: [] }
  const oran = (liste, key) => liste.find((x) => x.key === key)?.oran || 0
  const gerekce = []
  let toplam = 0
  let agirlik = 0
  istek.ruhlar.forEach((k) => {
    const o = oran(ozet.ruhlar, k)
    toplam += o
    agirlik += 1
    if (o > 0) gerekce.push(`${ruhBilgi(k).ikon} ${ruhBilgi(k).ad} ${Math.round(o * ozet.kisi)}/${ozet.kisi}`)
  })
  for (const [alan, deger] of [['tempo', istek.tempo], ['odak', istek.odak], ['yuk', istek.yuk]]) {
    if (!deger) continue
    agirlik += 0.5
    if (ozet[alan]?.key === deger) {
      toplam += 0.5
      gerekce.push(etiketBilgi(deger).ad)
    }
  }
  if (istek.kimle) {
    agirlik += 0.5
    const o = oran(ozet.kimle, istek.kimle)
    toplam += 0.5 * o
    if (o > 0) gerekce.push(`${etiketBilgi(istek.kimle).ad.toLocaleLowerCase('tr-TR')} izlenir`)
  }
  const ceza = (istek.kacin || []).reduce((t, k) => t + oran(ozet.ruhlar, k), 0)
  const puan = agirlik ? Math.max(0, toplam / agirlik - ceza * 0.6) : 0
  return { puan, gerekce }
}

// İki özetin ruh hâli benzerliği (kosinüs) — "bu ruh hâlinde başka filmler" için.
export function ruhBenzerligi(a, b) {
  if (!a || !b) return 0
  const v = (o) => Object.fromEntries(o.ruhlar.map((x) => [x.key, x.oran]))
  const va = v(a)
  const vb = v(b)
  const anahtarlar = new Set([...Object.keys(va), ...Object.keys(vb)])
  let c = 0
  let na = 0
  let nb = 0
  anahtarlar.forEach((k) => {
    c += (va[k] || 0) * (vb[k] || 0)
    na += (va[k] || 0) ** 2
    nb += (vb[k] || 0) ** 2
  })
  return na && nb ? c / Math.sqrt(na * nb) : 0
}
