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
    const onbellek = await kunyeOnbellegi()
    const sonuc = []
    let yeniOkunan = 0
    for (const k of liste) {
      const { kayit, yeni } = await kayitHazirla(k, onbellek)
      if (yeni) yeniOkunan++
      sonuc.push(kayit)
    }
    if (yeniOkunan) await kunyeOnbelleginiYaz(onbellek)
    return { kitaplar: sonuc, yeniOkunan }
  }

  // ---- Künye önbelleği (onbellek/bookinton): her kitap sayfası bir kez okunur ----
  async function kunyeOnbellegi() {
    const snap = await ref.get()
    return snap.exists ? snap.data().kitaplar || {} : {}
  }
  async function kunyeOnbelleginiYaz(onbellek) {
    // En yeni SAKLA kaydı tut
    const tutulan = Object.fromEntries(
      Object.entries(onbellek)
        .sort((a, b) => (b[1].tarih || '').localeCompare(a[1].tarih || ''))
        .slice(0, SAKLA)
    )
    await ref.set({ kitaplar: tutulan, guncelleme: FieldValue.serverTimestamp() })
  }
  // k: REST API'den gelen kitap nesnesi (id, date, link, title, _embedded)
  async function kayitHazirla(k, onbellek) {
    const id = String(k.id)
    if (onbellek[id]) return { kayit: onbellek[id], yeni: false }
    let kunye = { yazar: '', cevirmen: '', yayinevi: '', isbn: '', sayfa: null, baski: '' }
    try {
      kunye = kunyeAyikla(await getir(k.link, false))
      await bekle(400) // siteye nazik ol
    } catch (e) {
      console.error('bookinton künye:', k.link, e.message)
    }
    const medya = k._embedded?.['wp:featuredmedia']?.[0]
    const kayit = {
      bookintonId: k.id,
      baslik: varlikCoz(k.title?.rendered || '').slice(0, 200),
      link: k.link,
      tarih: (k.date || '').slice(0, 10),
      kapak: medya?.media_details?.sizes?.medium_large?.source_url || medya?.source_url || '',
      ...kunye,
      okunma: Date.now(),
    }
    onbellek[id] = kayit
    return { kayit, yeni: true }
  }

  // ---- v358.6: başlıkla Bookinton kitabı bulma (künye + ISBN için) ----
  const sade = (m) =>
    (m || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim()
  const ayniBaslik = (a, b) => {
    const x = sade(a)
    const y = sade(b)
    return !!x && !!y && (x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `))
  }
  const KITAP_ALANLARI = '_embed=wp:featuredmedia&_fields=id,date,link,title,_links,_embedded'

  async function slugIleKitap(slug) {
    const [k] = await getir(`${SITE}/wp-json/wp/v2/kitap?slug=${encodeURIComponent(slug)}&${KITAP_ALANLARI}`)
    return k || null
  }
  async function baslikIleKitap(baslik) {
    const liste = await getir(`${SITE}/wp-json/wp/v2/kitap?search=${encodeURIComponent(baslik)}&per_page=5&${KITAP_ALANLARI}`)
    return liste.find((k) => ayniBaslik(varlikCoz(k.title?.rendered || ''), baslik)) || null
  }
  const kitapSlugu = (href) => href.match(/bookinton\.com\/kitaplar\/(?:[^"'/?#]+\/)*([^"'/?#]+)\/?$/i)?.[1] || null

  // { baslik, yazar, link? } → künyeli kayıt (Bookinton'da yoksa yalnızca başlık+yazar)
  async function zenginlestir(aday, onbellek) {
    try {
      const slug = aday.link ? kitapSlugu(aday.link) : null
      const k = (slug && (await slugIleKitap(slug))) || (await baslikIleKitap(aday.baslik))
      if (k) {
        const { kayit, yeni } = await kayitHazirla(k, onbellek)
        return { kayit: { ...kayit, yazar: kayit.yazar || aday.yazar || '' }, yeni }
      }
    } catch (e) {
      console.error('bookinton zenginleştirme:', aday.baslik, e.message)
    }
    return { kayit: { baslik: aday.baslik, yazar: aday.yazar || '', link: aday.link || '', kapak: aday.kapak || '', isbn: '' }, yeni: false }
  }

  // ---- Öneri listesi yazısındaki kitaplar (v358.5, "Rafa aktar" için) ----
  // Yazının metni alınmaz; yalnızca içindeki /kitaplar/… bağlantıları sırasıyla
  // çıkarılır, her kitap API'den (slug ile) bulunur, künyesi önbellekten/sayfadan gelir.
  // v358.6: Liste yazılarında kitaplar bağlantısız başlık olarak yazılıyor:
  //   <h2>1. <em>Bir Noel Şarkısı</em> – Charles Dickens</h2>
  // Başlık satırları okunur; her kitap Bookinton'da (başlıkla) aranıp künyesi alınır.
  function listeBasliklariniAyikla(html) {
    const adaylar = []
    for (const m of html.matchAll(/<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi)) {
      const ham = m[1]
      const em = ham.match(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/i)?.[2]
      const metin = varlikCoz(ham.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
      const parca = metin.match(/^(?:\d{1,2}[.)-]\s*)?(.+?)\s+[–—-]\s+(.+)$/)
      if (!parca) continue
      const baslik = em ? varlikCoz(em.replace(/<[^>]+>/g, '')).trim() : parca[1].trim()
      const yazar = parca[2].replace(/\(.*?\)$/, '').trim()
      if (baslik.length < 2 || baslik.length > 150 || yazar.length > 80) continue
      const link = ham.match(/href="([^"]*bookinton\.com\/kitaplar\/[^"]+)"/i)?.[1] || ''
      if (!adaylar.some((a) => ayniBaslik(a.baslik, baslik))) adaylar.push({ baslik, yazar, link })
    }
    return adaylar
  }

  async function oneriListesiKitaplari(yaziId) {
    return onbellekliListe(`bookintonOneri2_${yaziId}`, async () => {
      const y = await getir(`${SITE}/wp-json/wp/v2/posts/${yaziId}?_fields=id,title,link,content`)
      const adaylar = listeBasliklariniAyikla(y.content?.rendered || '')
      const onbellek = await kunyeOnbellegi()
      const kitaplar = []
      let yeniOkunan = 0
      for (const aday of adaylar.slice(0, 10)) {
        const { kayit, yeni } = await zenginlestir(aday, onbellek)
        if (yeni) yeniOkunan++
        kitaplar.push(kayit)
      }
      if (yeniOkunan) await kunyeOnbelleginiYaz(onbellek)
      return { baslik: varlikCoz(y.title?.rendered || '').slice(0, 200), link: y.link, kitaplar, toplamBaglanti: adaylar.length }
    })
  }

  // ---------- Çok Satanlar (haftalık ilk 10) & Kitap Öneri Listeleri (v358.4) ----------
  // İkisi de 12 saatlik sunucu önbelleğiyle: istemci çağırsa bile Bookinton'a en fazla
  // günde iki kez gidilir. Çok satanlarda yalnızca "Bu Hafta" ilk 10 alınır (sıralamanın
  // tamamı değil), öneri listelerinde yalnızca başlık/görsel/bağlantı (yazı metni değil).
  const LISTE_TTL = 12 * 3600 * 1000
  const ONERI_KATEGORI = 746 // kitap-oneri-listeleri (slug ile çözülemezse)

  async function onbellekliListe(belgeAdi, uret) {
    const r = db.collection('onbellek').doc(belgeAdi)
    const s = await r.get()
    if (s.exists && Date.now() - (s.data().zaman || 0) < LISTE_TTL) return s.data()
    const veri = { ...(await uret()), zaman: Date.now() }
    await r.set(veri)
    return veri
  }

  function cokSatanAyikla(html) {
    const govde = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
    // "Bu Hafta" bölümü: "Tüm Zamanlar"a kadar
    const bas = govde.search(/Bu Hafta/i)
    const son = govde.search(/Tüm Zamanlar|Genel Sıralama/i)
    const bolum = bas >= 0 ? govde.slice(bas, son > bas ? son : undefined) : govde
    // Bağlantılar ve kapaklar: başlık → link / kapak eşlemesi
    const linkler = {}
    for (const m of bolum.matchAll(/<a[^>]+href="((?:https?:\/\/(?:www\.)?bookinton\.com)?\/kitaplar\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const metin = varlikCoz(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
      if (metin) linkler[metin.toLocaleLowerCase('tr-TR')] = m[1]
      const alt = m[2].match(/alt="([^"]+)"/)
      if (alt) linkler[varlikCoz(alt[1]).toLocaleLowerCase('tr-TR')] = m[1]
    }
    const kapaklar = {}
    for (const m of bolum.matchAll(/<img[^>]+>/gi)) {
      const alt = m[0].match(/alt="([^"]+)"/)?.[1]
      const src = m[0].match(/(?:data-src|src)="([^"]+)"/)?.[1]
      if (alt && src && !src.startsWith('data:')) kapaklar[varlikCoz(alt).toLocaleLowerCase('tr-TR')] = src
    }
    // v358.6: kapaksız kitaplarda sayfa kapak yerine baş harfi gösteriyor ("P") — atla
    const s = satirlar(bolum).filter((x) => !/^\D{1,2}$/.test(x))
    const sonuc = []
    for (let i = 0; i < s.length && sonuc.length < 10; i++) {
      // Biçim A: "3" / "Başlık" / "Yazar"   Biçim B: "3. Başlık" / "Yazar"
      let sira, baslik, yazar
      const a = s[i].match(/^#?(\d{1,2})\.?$/)
      const b = s[i].match(/^#?(\d{1,2})[.)-]\s+(.{2,})$/)
      if (a && s[i + 1] && s[i + 2]) [sira, baslik, yazar] = [Number(a[1]), s[i + 1], s[i + 2]]
      else if (b && s[i + 1]) [sira, baslik, yazar] = [Number(b[1]), b[2], s[i + 1]]
      if (!sira || sira !== sonuc.length + 1 || baslik.length > 150 || /^\d+$/.test(baslik)) continue
      const k = baslik.toLocaleLowerCase('tr-TR')
      sonuc.push({ sira, baslik, yazar: yazar.length <= 80 ? yazar : '', link: linkler[k] || '', kapak: kapaklar[k] || '' })
    }
    const hafta = varlikCoz(bolum.replace(/<[^>]+>/g, ' ')).match(/\b(\d{1,2}\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+\d{4})\b/)?.[1] || ''
    return { kitaplar: sonuc, hafta }
  }

  async function cokSatanlar() {
    return onbellekliListe('bookintonCokSatan2', async () => {
      const { kitaplar, hafta } = cokSatanAyikla(await getir(`${SITE}/cok-satanlar/`, false))
      if (kitaplar.length < 3) throw new Error('Çok satanlar listesi ayrıştırılamadı (sayfa yapısı değişmiş olabilir)')
      // v358.6: her kitabın künyesi (ISBN, kapak) — doğru kitap sayfasını açmak için
      const onbellek = await kunyeOnbellegi()
      let yeniOkunan = 0
      const zengin = []
      for (const k of kitaplar) {
        const { kayit, yeni } = await zenginlestir(k, onbellek)
        if (yeni) yeniOkunan++
        zengin.push({ ...kayit, sira: k.sira, baslik: kayit.baslik || k.baslik, kapak: kayit.kapak || k.kapak })
      }
      if (yeniOkunan) await kunyeOnbelleginiYaz(onbellek)
      return { kitaplar: zengin, hafta }
    })
  }

  async function oneriListeleri() {
    return onbellekliListe('bookintonOneriListeleri', async () => {
      let kategori = ONERI_KATEGORI
      try {
        kategori = (await getir(`${SITE}/wp-json/wp/v2/categories?slug=kitap-oneri-listeleri&_fields=id`))?.[0]?.id || ONERI_KATEGORI
      } catch {
        // varsayılan kimlikle devam
      }
      const yazilar = await getir(
        `${SITE}/wp-json/wp/v2/posts?categories=${kategori}&per_page=12&orderby=date&order=desc&_embed=wp:featuredmedia&_fields=id,date,link,title,_links,_embedded`
      )
      return {
        listeler: yazilar.map((y) => {
          const medya = y._embedded?.['wp:featuredmedia']?.[0]
          return {
            id: y.id,
            baslik: varlikCoz(y.title?.rendered || '').slice(0, 200),
            link: y.link,
            tarih: (y.date || '').slice(0, 10),
            gorsel: medya?.media_details?.sizes?.medium_large?.source_url || medya?.media_details?.sizes?.medium?.source_url || medya?.source_url || '',
          }
        }),
      }
    })
  }

  const bookintonListeler = onCall({ timeoutSeconds: 60, memory: '256MiB' }, async (request) => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
    try {
      if (request.data?.tur === 'coksatan') return await cokSatanlar()
      if (request.data?.tur === 'oneri') return await oneriListeleri()
      if (request.data?.tur === 'oneriDetay' && Number(request.data?.id) > 0) return await oneriListesiKitaplari(Number(request.data.id))
    } catch (e) {
      throw new HttpsError('unavailable', e.message)
    }
    throw new HttpsError('invalid-argument', 'Bilinmeyen liste')
  })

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

  return { bookintonYeniCikanlar, bookintonListeler, kunyeAyikla, cokSatanAyikla, listeBasliklariniAyikla }
}
