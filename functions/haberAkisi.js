// 📰 Otomatik haber akışı (v332)
// Günde 3 kez RSS kaynaklarını tarar → hassas konuları eler → Gemini ile Türkçe başlık + özgün
// kısa özet + kategori üretir → TMDB ile film/dizi/kişi kartı, görsel ve fragman eşler →
// haberTaslaklari koleksiyonuna yazar (v349; önceden haberler'e onayli:false yazıyordu). Hiçbir haber kendiliğinden yayına girmez;
// yönetici Haber Yönetimi sayfasından düzenler/onaylar/reddeder.
//
// Okuma maliyeti: her çalışma yalnızca 1 belge okur (sistem/haberAkisi: daha önce görülen
// haberlerin karmaları). Reddedilen haber tekrar gelmez, çünkü karması orada kalır.
// Bağımlılık yok: RSS ayrıştırma ve Gemini çağrısı düz fetch ile yapılır.

const crypto = require('crypto')
const { onSchedule } = require('firebase-functions/v2/scheduler')
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { defineSecret } = require('firebase-functions/params')

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')

const gn = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=tr&gl=TR&ceid=TR:tr`
const KAYNAKLAR = [
  { ad: 'Google Haberler · Sinema', url: gn('sinema film vizyon'), kategori: 'sinema' },
  { ad: 'Google Haberler · Dizi', url: gn('dizi yeni sezon'), kategori: 'dizi' },
  { ad: 'Google Haberler · Kitap', url: gn('kitap roman yeni çıkan'), kategori: 'kitap' },
  { ad: 'Google Haberler · Kültür-Sanat', url: gn('sergi tiyatro festival konser'), kategori: 'kultur-sanat' },
  { ad: 'Variety', url: 'https://variety.com/feed/', kategori: 'sinema' },
  { ad: 'IndieWire', url: 'https://www.indiewire.com/feed/', kategori: 'sinema' },
  { ad: 'Deadline', url: 'https://deadline.com/feed/', kategori: 'dizi' },
]
const KAYNAK_BASINA = 6 // her kaynaktan en yeni 6 haber değerlendirilir
const CALISMA_BASINA_TASLAK = 12 // bir çalışmada en çok 12 taslak (onay listesi boğulmasın)
const EN_ESKI_SAAT = 48
const PAKET = 15 // Gemini'ye tek istekte giden haber sayısı

// Yapay zekâya hiç gönderilmeden elenecek konular (başlık + özette geçerse).
// Kapalı topluluk olsa da soruşturmaya konu olabilecek hiçbir başlık taslağa bile düşmesin.
const HASSAS = [
  'siyaset', 'siyasi', 'cumhurbaşkan', 'erdoğan', 'bakan ', 'milletvekili', 'meclis', 'akp', 'ak parti', 'chp', 'mhp', 'dem parti', 'hdp', 'iyi parti',
  'seçim', 'israil', 'gazze', 'filistin', 'terör', 'pkk', 'fetö', 'savaş', 'darbe', 'soruşturma', 'gözaltı', 'tutuklan', 'mahkeme', 'dava ', 'iddianame',
  'yasaklan', 'sansür', 'rtük', 'boykot', 'protesto', 'eşcinsel', 'lgbt', 'cinsel', 'taciz', 'istismar', 'tecavüz', 'intihar', 'uyuşturucu', 'kürt', 'ermeni',
  'politic', 'trump', 'israel', 'gaza', 'palestin', ' war ', 'lawsuit', 'arrest', 'sexual', 'harass', 'abuse', 'assault', 'lgbt', 'gay ', 'transgender',
  'drug', 'suicide', 'boycott', 'protest', 'ukraine', 'russia', 'election',
]
const hassasMi = (metin) => {
  const m = ` ${metin.toLocaleLowerCase('tr-TR')} `
  return HASSAS.some((k) => m.includes(k))
}

// --- RSS ---
const varlikCoz = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
const etiketsiz = (s) => varlikCoz(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const etiket = (xml, ad) => {
  const m = xml.match(new RegExp(`<${ad}(?:\\s[^>]*)?>([\\s\\S]*?)</${ad}>`, 'i'))
  return m ? m[1] : ''
}
const nitelik = (xml, ad, nit) => {
  const m = xml.match(new RegExp(`<${ad}\\s[^>]*${nit}="([^"]+)"`, 'i'))
  return m ? varlikCoz(m[1]) : ''
}

async function rssOku(kaynak) {
  const r = await fetch(kaynak.url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Seyirdefteri haber akisi; +https://seyirdefteri.net)', Accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const xml = await r.text()
  const parcalar = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || []
  const sinir = Date.now() - EN_ESKI_SAAT * 3600 * 1000
  return parcalar
    .map((p) => {
      let baslik = etiketsiz(etiket(p, 'title'))
      const kaynakAdi = etiketsiz(etiket(p, 'source')) || kaynak.ad
      // Google Haberler başlığın sonuna " - Yayın Adı" ekler
      if (kaynakAdi && baslik.endsWith(` - ${kaynakAdi}`)) baslik = baslik.slice(0, -(kaynakAdi.length + 3))
      const link = etiketsiz(etiket(p, 'link')) || nitelik(p, 'link', 'href')
      const tarihMetni = etiketsiz(etiket(p, 'pubDate')) || etiketsiz(etiket(p, 'published')) || etiketsiz(etiket(p, 'updated'))
      const ozet = etiketsiz(etiket(p, 'description') || etiket(p, 'summary')).slice(0, 600)
      const gorsel = nitelik(p, 'media:content', 'url') || nitelik(p, 'media:thumbnail', 'url') || nitelik(p, 'enclosure', 'url')
      return { baslik, link, ozet, gorsel, tarih: Date.parse(tarihMetni) || Date.now(), kaynakAdi, varsayilanKategori: kaynak.kategori }
    })
    .filter((h) => h.baslik && h.link && h.tarih >= sinir)
    .sort((a, b) => b.tarih - a.tarih)
    .slice(0, KAYNAK_BASINA)
}

const karma = (s) => crypto.createHash('md5').update(s).digest('hex').slice(0, 12)
const baslikImzasi = (s) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü]+/g, ' ')
    .trim()
    .slice(0, 80)

// --- Gemini ---
// Model adları sık değiştiği için sabit yazılmaz: hesaba açık modeller listelenir, en yeni
// kararlı "flash-lite" (yoksa "flash") seçilir; kota/erişim hatasında sıradakine geçilir.
let modelSirasi = null
async function modelleriGetir(anahtar) {
  if (modelSirasi) return modelSirasi
  const yedek = ['gemini-2.5-flash-lite', 'gemini-2.5-flash']
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${anahtar}`)
    const j = await r.json()
    const adlar = (j.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((n) => /^gemini-\d+(\.\d+)?-flash/.test(n) && !/(tts|image|live|audio|exp|thinking|embedding|computer|native)/.test(n))
    const puan = (n) => parseFloat(n.match(/^gemini-(\d+(?:\.\d+)?)/)[1]) * 10 + (n.includes('lite') ? 1.5 : 0) - (n.includes('preview') ? 6 : 0)
    adlar.sort((a, b) => puan(b) - puan(a))
    modelSirasi = adlar.length ? adlar.slice(0, 4) : yedek
  } catch {
    modelSirasi = yedek
  }
  return modelSirasi
}

async function geminiJson(anahtar, istem) {
  const modeller = await modelleriGetir(anahtar)
  let sonHata = null
  for (const model of modeller) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${anahtar}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: istem }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
        }),
        signal: AbortSignal.timeout(60000),
      })
      if (!r.ok) {
        sonHata = new Error(`${model}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
        continue
      }
      const j = await r.json()
      const metin = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
      return { model, veri: JSON.parse(metin.replace(/^```(?:json)?|```$/g, '').trim()) }
    } catch (e) {
      sonHata = e
    }
  }
  throw sonHata || new Error('Gemini yanıt vermedi')
}

const ISTEM = (haberler) => `Sen Seyirdefteri adlı kapalı bir sinema-dizi-kitap-kültür topluluğunun haber editörüsün.
Aşağıdaki haber başlıkları ve kısa özetleri (bazıları İngilizce) için her biri hakkında karar ver.

KURALLAR:
- "uygun": false olsun eğer haber şunlardan biriyse ya da bunlara değiniyorsa: siyaset, din, savaş, terör, suç/yargı/dava,
  cinsellik, LGBT, taciz/istismar, intihar, uyuşturucu, Türkiye'nin resmî tutumuyla çelişebilecek her konu, magazin dedikodusu,
  ünlülerin özel hayatı, reklam/indirim/kampanya, gişe dışı ticari şirket haberleri, sinema/dizi/kitap/kültür-sanatla ilgisiz konular.
  Emin değilsen false yaz.
- "baslik": Türkçe, en çok 90 karakter, merak uyandıran ama abartısız, tık tuzağı değil.
- "icerik": Türkçe, 2-3 cümlelik ÖZGÜN özet. Kaynağı kopyalama, kendi cümlelerinle yaz. Yalnızca verilen bilgiyi kullan, uydurma.
- "kategori": "sinema" | "dizi" | "kitap" | "kisi" (bir oyuncu/yönetmen/yazar hakkındaysa) | "kultur-sanat".
- "eserTur": haber tek bir film/dizi/kitap hakkındaysa "film" | "dizi" | "kitap", tek bir kişi hakkındaysa "kisi", değilse "yok".
- "eserAdi": eserin ORİJİNAL adı ya da kişinin adı (bilinmiyorsa boş).
- "eserYil": biliniyorsa yıl (sayı), yoksa null.

Yalnızca şu biçimde JSON dizi döndür (her haber için bir nesne, "i" verilen numara):
[{"i":0,"uygun":true,"baslik":"","icerik":"","kategori":"","eserTur":"","eserAdi":"","eserYil":null}]

HABERLER:
${haberler.map((h, i) => `#${i} [${h.kaynakAdi}] ${h.baslik}\n${h.ozet}`).join('\n\n')}`

// --- TMDB ---
const TMDB = 'https://api.themoviedb.org/3'
const tj = (url) => fetch(url, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)

async function fragmanBul(apiKey, tip, id) {
  for (const dil of ['tr-TR', 'en-US']) {
    const v = await tj(`${TMDB}/${tip}/${id}/videos?api_key=${apiKey}&language=${dil}`)
    const yt = (v?.results || []).filter((x) => x.site === 'YouTube' && ['Trailer', 'Teaser'].includes(x.type))
    const secilen = yt.find((x) => x.type === 'Trailer' && x.official) || yt.find((x) => x.type === 'Trailer') || yt[0]
    if (secilen) return secilen.key
  }
  return ''
}

async function tmdbEslestir(apiKey, o) {
  const ad = (o.eserAdi || '').trim()
  if (!ad) return {}
  if (o.eserTur === 'film' || o.eserTur === 'dizi') {
    const tip = o.eserTur === 'film' ? 'movie' : 'tv'
    const yilP = o.eserYil ? (tip === 'movie' ? `&year=${o.eserYil}` : `&first_air_date_year=${o.eserYil}`) : ''
    let s = await tj(`${TMDB}/search/${tip}?api_key=${apiKey}&language=tr-TR&query=${encodeURIComponent(ad)}${yilP}`)
    if (!s?.results?.length && yilP) s = await tj(`${TMDB}/search/${tip}?api_key=${apiKey}&language=tr-TR&query=${encodeURIComponent(ad)}`)
    const e = s?.results?.[0]
    if (!e) return {}
    return {
      ilgiliTur: o.eserTur === 'film' ? 'sinema' : 'dizi',
      ilgiliDisId: String(e.id),
      ilgiliBaslik: e.title || e.name || ad,
      ilgiliPosterUrl: e.poster_path ? `https://image.tmdb.org/t/p/w342${e.poster_path}` : '',
      tmdbGorsel: e.backdrop_path ? `https://image.tmdb.org/t/p/w780${e.backdrop_path}` : e.poster_path ? `https://image.tmdb.org/t/p/w500${e.poster_path}` : '',
      fragmanId: await fragmanBul(apiKey, tip, e.id),
    }
  }
  if (o.eserTur === 'kisi') {
    const s = await tj(`${TMDB}/search/person?api_key=${apiKey}&language=tr-TR&query=${encodeURIComponent(ad)}`)
    const k = s?.results?.[0]
    if (!k) return {}
    return {
      ilgiliTur: 'kisi',
      ilgiliDisId: String(k.id),
      ilgiliBaslik: k.name || ad,
      ilgiliPosterUrl: k.profile_path ? `https://image.tmdb.org/t/p/w342${k.profile_path}` : '',
      tmdbGorsel: k.profile_path ? `https://image.tmdb.org/t/p/w500${k.profile_path}` : '',
    }
  }
  return {}
}

// --- Ana iş ---
module.exports = function haberAkisi({ db, FieldValue, TMDB_API_KEY }) {
  const durumRef = db.collection('sistem').doc('haberAkisi')

  async function calistir() {
    const rapor = { eklenen: 0, hassasElenen: 0, yzElenen: 0, tekrar: 0, kaynakHatalari: [], model: '' }
    const durumSnap = await durumRef.get()
    const gorulenler = new Set(durumSnap.exists ? durumSnap.data().gorulenler || [] : [])

    // 1) RSS'leri paralel oku (biri bozulursa diğerleri devam eder)
    const sonuclar = await Promise.allSettled(KAYNAKLAR.map(rssOku))
    const adaylar = []
    const buTurdekiImzalar = new Set()
    sonuclar.forEach((s, i) => {
      if (s.status === 'rejected') return rapor.kaynakHatalari.push(`${KAYNAKLAR[i].ad}: ${s.reason?.message || s.reason}`)
      for (const h of s.value) {
        const k1 = karma(h.link)
        const k2 = karma(baslikImzasi(h.baslik))
        if (gorulenler.has(k1) || gorulenler.has(k2) || buTurdekiImzalar.has(k2)) {
          rapor.tekrar++
          continue
        }
        buTurdekiImzalar.add(k2)
        h.karmalar = [k1, k2]
        if (hassasMi(`${h.baslik} ${h.ozet}`)) {
          rapor.hassasElenen++
          h.karmalar.forEach((k) => gorulenler.add(k))
          continue
        }
        adaylar.push(h)
      }
    })

    // 2) Gemini ile paketler hâlinde değerlendir
    const secilenler = []
    for (let i = 0; i < adaylar.length && secilenler.length < CALISMA_BASINA_TASLAK; i += PAKET) {
      const paket = adaylar.slice(i, i + PAKET)
      let sonuc
      try {
        sonuc = await geminiJson(GEMINI_API_KEY.value(), ISTEM(paket))
      } catch (e) {
        rapor.kaynakHatalari.push(`Gemini: ${e.message}`.slice(0, 300))
        break // bu paketler "görüldü" sayılmaz, sonraki çalışmada yeniden denenir
      }
      rapor.model = sonuc.model
      const liste = Array.isArray(sonuc.veri) ? sonuc.veri : sonuc.veri?.haberler || []
      paket.forEach((h) => h.karmalar.forEach((k) => gorulenler.add(k)))
      for (const o of liste) {
        const h = paket[o?.i]
        if (!h) continue
        if (!o.uygun || !o.baslik || !o.icerik || hassasMi(`${o.baslik} ${o.icerik}`)) {
          rapor.yzElenen++
          continue
        }
        if (secilenler.length < CALISMA_BASINA_TASLAK) secilenler.push({ h, o })
      }
    }

    // 3) TMDB eşle ve taslak olarak yaz
    const KATEGORILER = ['sinema', 'dizi', 'kitap', 'kisi', 'kultur-sanat']
    for (const { h, o } of secilenler) {
      const t = await tmdbEslestir(TMDB_API_KEY.value(), o).catch(() => ({}))
      // v349: taslaklar ayrı koleksiyonda — haber vitrinleri onları boşuna okumasın
      await db.collection('haberTaslaklari').add({
        kategori: KATEGORILER.includes(o.kategori) ? o.kategori : h.varsayilanKategori,
        baslik: String(o.baslik).slice(0, 140),
        icerik: String(o.icerik).slice(0, 1200),
        gorselUrl: t.tmdbGorsel || h.gorsel || '',
        ilgiliTur: t.ilgiliTur || null,
        ilgiliDisId: t.ilgiliDisId || null,
        ilgiliBaslik: t.ilgiliBaslik || '',
        ilgiliPosterUrl: t.ilgiliPosterUrl || '',
        fragmanId: t.fragmanId || '',
        instagramUrl: '',
        ekleyenId: 'haber-akisi',
        ekleyenAdi: 'Haber Akışı 🤖',
        tarih: FieldValue.serverTimestamp(),
        onayli: false,
        oneCikan: false,
        begenenler: [],
        otomatik: true,
        kaynakUrl: h.link,
        kaynakAdi: h.kaynakAdi,
        kaynakBaslik: h.baslik.slice(0, 200),
      })
      rapor.eklenen++
    }

    // 3b) v349 geçişi: eski sürümde haberler'e onaysız yazılmış otomatik taslakları taşı (yoksa 1 okuma)
    try {
      const eskiler = await db.collection('haberler').where('otomatik', '==', true).where('onayli', '==', false).limit(100).get()
      for (const d of eskiler.docs) {
        await db.collection('haberTaslaklari').doc(d.id).set(d.data())
        await d.ref.delete()
      }
      if (eskiler.size) rapor.tasinan = eskiler.size
    } catch (e) {
      console.warn('eski taslak taşıma:', e.message)
    }

    // 4) Görülenleri sakla (en yeni 3000 karma)
    await durumRef.set(
      { gorulenler: [...gorulenler].slice(-3000), sonCalisma: FieldValue.serverTimestamp(), sonRapor: rapor },
      { merge: true }
    )
    console.log('haberAkisi raporu', JSON.stringify(rapor))
    return rapor
  }

  const ayar = { secrets: [GEMINI_API_KEY, TMDB_API_KEY], timeoutSeconds: 300, memory: '512MiB' }

  return {
    haberAkisi: onSchedule({ ...ayar, schedule: '0 9,15,21 * * *', timeZone: 'Europe/Istanbul' }, async () => {
      await calistir()
    }),
    // Yönetici panelinden "Şimdi topla" düğmesi
    haberAkisiniCalistir: onCall(ayar, async (request) => {
      const uid = request.auth?.uid
      if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
      const k = await db.collection('kullanicilar').doc(uid).get()
      if (k.data()?.yonetici !== true) throw new HttpsError('permission-denied', 'Yalnızca yönetici')
      return calistir()
    }),
  }
}
