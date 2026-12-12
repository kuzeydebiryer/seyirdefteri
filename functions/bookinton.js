// ==================== 📚 BOOKINTON — YENİ ÇIKANLAR (v358.3) ====================
// bookinton.com "Yeni Çıkanlar" kategorisinden aday kitaplar.
//  • Liste: sitenin herkese açık WordPress REST API'si (/wp-json/wp/v2/kitap).
//  • Künye (yazar, çevirmen, yayınevi, ISBN, sayfa, Türkçe baskı) API'de yok; yalnızca
//    kitap sayfasındaki "Künye" tablosunda. Her kitabın sayfası YALNIZCA BİR KEZ okunur,
//    sonuç onbellek/bookinton belgesinde saklanır (siteye yük bindirmemek için).
//  • Sitenin yazıları (inceleme/özet) alınmaz; yalnızca bibliyografik bilgi + bağlantı.
// İstemciye salt okunur onbellek koleksiyonuna admin SDK ile yazılır — rules DEĞİŞMEDİ.

const SITE = 'https://bookinton.com'
const UA = 'SeyirdefteriBot/1.0 (+https://seyirdefteri.net; kapali kitap kulubu)'
const VARSAYILAN_TERIM = 968 // yeni-cikanlar (slug ile çözülemezse)
const SAKLA = 200 // önbellekte en fazla kaç kitap tutulsun

module.exports = ({ db, FieldValue, onCall, HttpsError }) => {
  const ref = db.collection('onbellek').doc('bookinton')
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms))

  async function getir(url, json = true) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/html' } })
    if (!res.ok) throw new Error(`Bookinton ${res.status}`)
    return json ? res.json() : res.text()
  }

  const varlikCoz = (s) =>
    s
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')

  // HTML → satırlar (blok etiketleri satır sonu). Künye tablosu "Etiket / Değer"
  // olarak art arda satırlar ya da "Etiket: Değer" olarak çıkar.
  function satirlar(html) {
    const govde = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
    return varlikCoz(govde.replace(/<\/?(tr|td|th|li|dt|dd|p|div|br|h\d|span|strong|b|table|tbody|ul|dl)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''))
      .split('\n')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
  }

  const ETIKETLER = {
    yazar: /^yazar(lar)?$/i,
    cevirmen: /^çevirmen(ler)?$/i,
    yayinevi: /^yayınevi$/i,
    isbn: /^isbn$/i,
    sayfa: /^sayfa sayısı$/i,
    baski: /^türkçe baskı$/i,
  }

  function kunyeAyikla(html) {
    const s = satirlar(html)
    // "Künye" başlığından sonrasına bak (yoksa tüm sayfa)
    const bas = Math.max(0, s.findIndex((x) => /^künye$/i.test(x)))
    const k = {}
    for (let i = bas; i < Math.min(s.length, bas + 120); i++) {
      for (const [alan, re] of Object.entries(ETIKETLER)) {
        if (k[alan]) continue
        const ikiNokta = s[i].match(/^([^:|]{2,20})\s*[:|]\s*(.+)$/)
        if (ikiNokta && re.test(ikiNokta[1].trim())) k[alan] = ikiNokta[2].trim()
        else if (re.test(s[i].replace(/\s*[:：]$/, '')) && s[i + 1]) k[alan] = s[i + 1]
      }
    }
    const isbn = (k.isbn || '').replace(/[^\dXx]/g, '')
    return {
      yazar: (k.yazar || '').slice(0, 120),
      cevirmen: (k.cevirmen || '').slice(0, 120),
      yayinevi: (k.yayinevi || '').slice(0, 80),
      isbn: isbn.length === 13 || isbn.length === 10 ? isbn : '',
      sayfa: parseInt(k.sayfa, 10) || null,
      baski: (k.baski || '').slice(0, 40),
    }
  }

  async function terimId() {
    try {
      const t = await getir(`${SITE}/wp-json/wp/v2/kitap_kategori?slug=yeni-cikanlar&_fields=id`)
      return t?.[0]?.id || VARSAYILAN_TERIM
    } catch {
      return VARSAYILAN_TERIM
    }
  }

  // sayfa: API sayfası (1 = en yeni 20 kitap)
  async function bookintonYeniCikanlariGetir(sayfa = 1) {
    const terim = await terimId()
    const liste = await getir(
      `${SITE}/wp-json/wp/v2/kitap?kitap_kategori=${terim}&per_page=20&page=${sayfa}&orderby=date&order=desc` +
        `&_embed=wp:featuredmedia&_fields=id,date,link,title,featured_media,_links,_embedded`
    )
    const snap = await ref.get()
    const onbellek = snap.exists ? snap.data().kitaplar || {} : {}
    let yeniOkunan = 0

    const sonuc = []
    for (const k of liste) {
      const id = String(k.id)
      let kayit = onbellek[id]
      if (!kayit) {
        let kunye = { yazar: '', cevirmen: '', yayinevi: '', isbn: '', sayfa: null, baski: '' }
        try {
          kunye = kunyeAyikla(await getir(k.link, false))
          yeniOkunan++
          await bekle(400) // siteye nazik ol
        } catch (e) {
          console.error('bookinton künye:', k.link, e.message)
        }
        const medya = k._embedded?.['wp:featuredmedia']?.[0]
        kayit = {
          bookintonId: k.id,
          baslik: varlikCoz(k.title?.rendered || '').slice(0, 200),
          link: k.link,
          tarih: (k.date || '').slice(0, 10),
          kapak: medya?.media_details?.sizes?.medium_large?.source_url || medya?.source_url || '',
          ...kunye,
          okunma: Date.now(),
        }
        onbellek[id] = kayit
      }
      sonuc.push(kayit)
    }

    if (yeniOkunan) {
      // En yeni SAKLA kaydı tut
      const tutulan = Object.fromEntries(
        Object.entries(onbellek)
          .sort((a, b) => (b[1].tarih || '').localeCompare(a[1].tarih || ''))
          .slice(0, SAKLA)
      )
      await ref.set({ kitaplar: tutulan, guncelleme: FieldValue.serverTimestamp() })
    }
    return { kitaplar: sonuc, yeniOkunan }
  }

  // Topluluk üyeleri (giriş yapmış herkes) çağırabilir
  const bookintonYeniCikanlar = onCall({ timeoutSeconds: 120, memory: '256MiB' }, async (request) => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
    const sayfa = Math.min(Math.max(Number(request.data?.sayfa) || 1, 1), 10)
    try {
      return await bookintonYeniCikanlariGetir(sayfa)
    } catch (e) {
      throw new HttpsError('unavailable', `Bookinton'a ulaşılamadı: ${e.message}`)
    }
  })

  return { bookintonYeniCikanlar, kunyeAyikla }
}
