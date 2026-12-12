const { initializeApp } = require('firebase-admin/app')
const { getFirestore, FieldValue } = require('firebase-admin/firestore')
const { getMessaging } = require('firebase-admin/messaging')
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require('firebase-functions/v2/firestore')
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { onSchedule } = require('firebase-functions/v2/scheduler')
const { defineSecret } = require('firebase-functions/params')
const { setGlobalOptions } = require('firebase-functions/v2')

initializeApp()
const db = getFirestore()

// Küçük bir topluluk için gereksiz maliyetten kaçınmak adına bölge/eşzamanlılık
// sınırlarını düşük tutuyoruz — 2M ücretsiz çağrı/ay kotasının fersah fersah
// altında kalınıyor zaten, ama "yanlışlıkla ölçeklenme" riskine karşı bilinçli.
setGlobalOptions({ region: 'europe-west1', maxInstances: 5 })

// Bir topluluğun (belirtilen kişi hariç) tüm üye UID'lerini toplar.
async function topluluklarUyeUidleriGetir(topluluklId, haricUid) {
  const uyelerSnap = await db.collection('topluluklar').doc(topluluklId).collection('uyeler').get()
  return uyelerSnap.docs.map((d) => d.id).filter((uid) => uid !== haricUid)
}

// Bir kullanıcının takipçilerinin UID'lerini toplar — "takip aktivitesi"
// bildirimleri (biri bir kitaba başladı/bitirdi, günce paylaştı) için.
async function takipciUidleriGetir(uid) {
  const snap = await db.collection('kullanicilar').doc(uid).collection('takipciler').get()
  return snap.docs.map((d) => d.id)
}

// Hem UYGULAMA İÇİ bildirim kaydı (bildirimler koleksiyonu — bir bildirim
// merkezinde geri dönüp görülebilsin diye) hem de PUSH bildirimi (token'ı
// varsa) gönderir. İkisi ayrı kavramlar: uygulama içi kayıt HERKESE (push
// izni olsun olmasın) yazılır, push sadece token'ı olanlara gider.
async function bildirimleriYazVeGonder(aliciUidler, { tur, baslik, govde, url }) {
  if (aliciUidler.length === 0) return

  // 1) Uygulama içi bildirim merkezi kaydı — toplu yazım (batch).
  const batch = db.batch()
  aliciUidler.forEach((uid) => {
    const ref = db.collection('bildirimler').doc()
    batch.set(ref, {
      kullaniciId: uid,
      tur,
      baslik,
      govde,
      url,
      okunduMu: false,
      olusturmaTarihi: FieldValue.serverTimestamp(),
    })
  })
  await batch.commit()

  // 2) Push bildirimi — sadece cihaz token'ı olan alıcılara.
  const ciftler = []
  await Promise.all(
    aliciUidler.map(async (uid) => {
      const tokenSnap = await db.collection('kullanicilar').doc(uid).collection('bildirimTokenlari').get()
      tokenSnap.docs.forEach((d) => ciftler.push({ uid, token: d.id }))
    })
  )
  if (ciftler.length === 0) return

  const yanit = await getMessaging().sendEachForMulticast({
    tokens: ciftler.map((c) => c.token),
    notification: { title: baslik, body: govde },
    data: { url },
    webpush: { fcmOptions: { link: url } },
  })

  // Artık geçersiz (uygulama kaldırılmış, izin geri alınmış vb.) token'ları
  // temizle — aksi halde zamanla ölü token'lar birikip her seferinde boşuna
  // gönderim denemesi yapılır.
  const silinecekler = []
  yanit.responses.forEach((r, i) => {
    if (!r.success && r.error?.code === 'messaging/registration-token-not-registered') {
      silinecekler.push(ciftler[i])
    }
  })
  await Promise.all(
    silinecekler.map((c) => db.collection('kullanicilar').doc(c.uid).collection('bildirimTokenlari').doc(c.token).delete())
  )
}

// Bir topluluğa yeni etkinlik eklendiğinde, o topluluğun (ekleyen hariç)
// tüm üyelerine bildirim gönderir.
exports.yeniEtkinlikBildirimi = onDocumentCreated('gelecekEtkinlikler/{etkinlikId}', async (event) => {
  const veri = event.data.data()
  if (!veri?.topluluklId) return
  const aliciUidler = await topluluklarUyeUidleriGetir(veri.topluluklId, veri.olusturanId)
  await bildirimleriYazVeGonder(aliciUidler, {
    tur: 'topluluk_etkinlik',
    baslik: `🏛 ${veri.topluluklAd || 'Topluluk'}`,
    govde: `Yeni etkinlik: ${veri.baslik}`,
    url: `/topluluk/${veri.topluluklId}`,
  })
})

// Bir topluluk sohbetine yeni mesaj gelince (Oscar/Festival gibi genel
// sohbetler hariç — sadece "topluluk_" önekli konumId'ler), o topluluğun
// (gönderen hariç) üyelerine bildirim gönderir.
exports.yeniSohbetMesajiBildirimi = onDocumentCreated('sohbetMesajlari/{mesajId}', async (event) => {
  const veri = event.data.data()
  if (!veri?.konumId?.startsWith('topluluk_')) return
  const topluluklId = veri.konumId.replace('topluluk_', '')
  const aliciUidler = await topluluklarUyeUidleriGetir(topluluklId, veri.kullaniciId)
  await bildirimleriYazVeGonder(aliciUidler, {
    tur: 'topluluk_sohbet',
    baslik: `💬 ${veri.kullaniciAdi || 'Biri'}`,
    govde: (veri.mesaj || '').slice(0, 120),
    url: `/topluluk/${topluluklId}`,
  })
})

// Takip aktivitesi #1: biri bir esere BAŞLADIĞINDA/BİTİRDİĞİNDE, takipçilerine
// haber verir. Sadece 'baslama'/'bitirme' olayları — normal puanlama (olayTuru
// boş) VEYA Letterboxd toplu içe aktarımı (o da olayTuru yazmıyor) TETİKLEMEZ,
// aksi halde birisi 3000 filmlik geçmişini içe aktardığında takipçilerine 3000
// bildirim gönderilirdi.
exports.yeniGunlukAktivitesiBildirimi = onDocumentCreated('gunlukKayitlari/{kayitId}', async (event) => {
  const veri = event.data.data()
  if (!['baslama', 'bitirme'].includes(veri?.olayTuru)) return
  const aliciUidler = await takipciUidleriGetir(veri.kullaniciId)
  const eylemMetni = veri.olayTuru === 'baslama' ? 'başladı' : 'bitirdi'
  const url = veri.tur === 'kitap' ? `/kitap/${veri.disId}` : veri.tur === 'dizi' ? `/dizi/${veri.disId}` : `/film/${veri.disId}`
  await bildirimleriYazVeGonder(aliciUidler, {
    tur: 'takip_aktivite',
    baslik: `👤 ${veri.kullaniciAdi || 'Takip ettiğin biri'}`,
    govde: `${veri.baslik} — ${eylemMetni}`,
    url,
  })
})

// Takip aktivitesi #2: biri günce (film/dizi/kitap/yazı/gezi/etkinlik) paylaştığında.
exports.yeniGonderiBildirimi = onDocumentCreated('gonderiler/{gonderiId}', async (event) => {
  const veri = event.data.data()
  if (!veri?.yazarId) return
  const aliciUidler = await takipciUidleriGetir(veri.yazarId)
  await bildirimleriYazVeGonder(aliciUidler, {
    tur: 'takip_aktivite',
    baslik: `✍️ ${veri.yazarAdi || 'Biri'}`,
    govde: `Yeni günce: ${veri.baslik}`,
    url: `/gonderi/${event.params.gonderiId}`,
  })
})

// --- Film Müziği (Spotify) ---------------------------------------------
// Spotify'ın Client Credentials akışı bir "client secret" gerektiriyor —
// bu SADECE sunucu tarafında (burada) tutulmalı, tarayıcı koduna asla
// gömülmemeli (Spotify'ın geliştirici şartları da bunu yasaklıyor). Bu
// yüzden istemci doğrudan Spotify'a değil, bu fonksiyona istek atıyor.
//
// Sonuç Firestore'a önbelleklenir (filmMuzikleri/{tmdbId}) — aynı film için
// ikinci bir ziyaret Spotify'a hiç gitmez, sadece Firestore'dan okur (ve bu
// da zaten fonksiyonun İÇİNDE olduğu için istemci tarafında ekstra bir
// okuma maliyeti oluşturmaz).
const SPOTIFY_CLIENT_ID = defineSecret('SPOTIFY_CLIENT_ID')
const SPOTIFY_CLIENT_SECRET = defineSecret('SPOTIFY_CLIENT_SECRET')
const TMDB_API_KEY = defineSecret('TMDB_API_KEY')

let spotifyTokenOnbellek = { token: null, sonaErmeMs: 0 }

async function spotifyTokenGetir(clientId, clientSecret) {
  if (spotifyTokenOnbellek.token && Date.now() < spotifyTokenOnbellek.sonaErmeMs) {
    return spotifyTokenOnbellek.token
  }
  const yetki = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${yetki}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })
  if (!res.ok) throw new HttpsError('unavailable', 'Spotify token alınamadı')
  const veri = await res.json()
  // Süresi dolmadan biraz önce (60sn pay) yenilenmiş sayalım.
  spotifyTokenOnbellek = { token: veri.access_token, sonaErmeMs: Date.now() + (veri.expires_in - 60) * 1000 }
  return veri.access_token
}

// Türkçe karakterleri sadeleştirip küçük harfe çeviren gevşek karşılaştırma
// — "Éric Serra" ile "eric serra" gibi ufak yazım farklarını tolere etsin.
// utils/metinNormallestir.js'teki aksansizKucultulmus ile AYNI mantık
// (Nobel yazar eşleştirmede de bu sıra önemliydi): önce NFD ile aksanları
// ayır ve sil, SONRA Türkçe yerel kurallarına göre küçült — sıra tersse
// "İ"/"I" gibi harfler yanlış eşleşir (Node.js'in de Türkçe locale desteği
// var, aynı fonksiyon burada sunucu tarafında yeniden yazıldı çünkü
// frontend'deki ES module dosyasını CommonJS fonksiyonlara import edemiyoruz).
function sadelestir(metin) {
  return (metin || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('tr-TR')
    .trim()
}

exports.filmMuzigiGetir = onCall({ secrets: [SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET] }, async (request) => {
  const { tmdbId, filmAdi, yil, bestekarAdi, zorlaYenile } = request.data || {}
  if (!tmdbId || !filmAdi) throw new HttpsError('invalid-argument', 'tmdbId ve filmAdi gerekli')

  const cacheRef = db.collection('filmMuzikleri').doc(String(tmdbId))
  if (!zorlaYenile) {
    const cacheSnap = await cacheRef.get()
    if (cacheSnap.exists) return cacheSnap.data()
  }

  try {
    const token = await spotifyTokenGetir(SPOTIFY_CLIENT_ID.value(), SPOTIFY_CLIENT_SECRET.value())
    const sorgu = yil ? `album:"${filmAdi}" year:${yil}` : `album:"${filmAdi}"`
    // Tek sonuç yerine birkaçını çekip, varsa bestekar adıyla eşleşeni
    // seçiyoruz — "Sil Baştan" sorununu (alakasız bir Türkçe şarkının
    // yanlışlıkla eşleşmesi) bu doğrulama önlüyor.
    const ararUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(sorgu)}&type=album&limit=5`
    const ararRes = await fetch(ararUrl, { headers: { Authorization: `Bearer ${token}` } })
    if (!ararRes.ok) throw new HttpsError('unavailable', 'Spotify araması başarısız')
    const ararVeri = await ararRes.json()
    const sonuclar = ararVeri.albums?.items || []

    let secilenAlbum = null
    let guvenSeviyesi = 'yuksek' // 'yuksek' (bestekar eşleşti) | 'orta' (yıl yakınlığı) | 'dusuk' (bestekarsız ilk sonuç)
    if (bestekarAdi) {
      const bestekarSade = sadelestir(bestekarAdi)
      secilenAlbum = sonuclar.find((a) => (a.artists || []).some((s) => sadelestir(s.name).includes(bestekarSade) || bestekarSade.includes(sadelestir(s.name))))

      // Bestekar hiçbir sonuçla eşleşmedi — bu genelde "various artists"
      // tarzı derleme soundtrack'lerde olur (tek bir bestekara bağlı değil).
      // İkinci bir sinyal olarak, filmin çıkış yılına EN YAKIN albümü kabul
      // ediyoruz (±1 yıl içindeyse) — kör kabul etmekten daha güvenli, ama
      // bestekar eşleşmesi kadar kesin değil, o yüzden ayrı bir güven
      // seviyesiyle işaretliyoruz.
      if (!secilenAlbum && yil) {
        let enYakin = null
        let enKucukFark = Infinity
        for (const a of sonuclar) {
          const albumYili = parseInt((a.release_date || '').slice(0, 4), 10)
          if (!albumYili) continue
          const fark = Math.abs(albumYili - Number(yil))
          if (fark <= 1 && fark < enKucukFark) {
            enKucukFark = fark
            enYakin = a
          }
        }
        if (enYakin) {
          secilenAlbum = enYakin
          guvenSeviyesi = 'orta'
        }
      }
    } else {
      secilenAlbum = sonuclar[0] || null
      guvenSeviyesi = 'dusuk'
    }

    const albumId = secilenAlbum?.id || null
    const sonuc = {
      spotifyAlbumId: albumId,
      guvenSeviyesi: albumId ? guvenSeviyesi : null,
      eslesenSanatci: secilenAlbum?.artists?.[0]?.name || null,
      guncellemeTarihi: FieldValue.serverTimestamp(),
    }
    await cacheRef.set(sonuc)
    return sonuc
  } catch (err) {
    // Spotify'da bu film için soundtrack bulunamaması NORMAL bir durum
    // (özellikle küçük/bağımsız yapımlarda) — hatayı da "bulunamadı" olarak
    // önbellekliyoruz ki her ziyarette tekrar tekrar aranmasın.
    const sonuc = { spotifyAlbumId: null, guncellemeTarihi: FieldValue.serverTimestamp() }
    await cacheRef.set(sonuc)
    return sonuc
  }
})

// --- Dizi Müziği (Spotify) ----------------------------------------------
// filmMuzigiGetir ile birebir aynı mantık — sadece arama sorgusu ve önbellek
// koleksiyonu diziye özel. Not: dizilerin çoğunda (filmlerin aksine) resmi
// bir "soundtrack albümü" Spotify'da yok — bu normal, isabet oranı filme
// göre daha düşük olacak, bulunamayan sessizce gizleniyor (widget kendi
// tarafında null'ı zaten görmezden geliyor).
exports.diziMuzigiGetir = onCall({ secrets: [SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET] }, async (request) => {
  const { tmdbId, diziAdi, yil, bestekarAdi, zorlaYenile } = request.data || {}
  if (!tmdbId || !diziAdi) throw new HttpsError('invalid-argument', 'tmdbId ve diziAdi gerekli')

  const cacheRef = db.collection('diziMuzikleri').doc(String(tmdbId))
  if (!zorlaYenile) {
    const cacheSnap = await cacheRef.get()
    if (cacheSnap.exists) return cacheSnap.data()
  }

  try {
    const token = await spotifyTokenGetir(SPOTIFY_CLIENT_ID.value(), SPOTIFY_CLIENT_SECRET.value())
    const sorgu = yil ? `album:"${diziAdi}" year:${yil}` : `album:"${diziAdi}"`
    const ararUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(sorgu)}&type=album&limit=5`
    const ararRes = await fetch(ararUrl, { headers: { Authorization: `Bearer ${token}` } })
    if (!ararRes.ok) throw new HttpsError('unavailable', 'Spotify araması başarısız')
    const ararVeri = await ararRes.json()
    const sonuclar = ararVeri.albums?.items || []

    let secilenAlbum = null
    let guvenSeviyesi = 'yuksek'
    if (bestekarAdi) {
      const bestekarSade = sadelestir(bestekarAdi)
      secilenAlbum = sonuclar.find((a) => (a.artists || []).some((s) => sadelestir(s.name).includes(bestekarSade) || bestekarSade.includes(sadelestir(s.name))))

      if (!secilenAlbum && yil) {
        let enYakin = null
        let enKucukFark = Infinity
        for (const a of sonuclar) {
          const albumYili = parseInt((a.release_date || '').slice(0, 4), 10)
          if (!albumYili) continue
          const fark = Math.abs(albumYili - Number(yil))
          if (fark <= 1 && fark < enKucukFark) {
            enKucukFark = fark
            enYakin = a
          }
        }
        if (enYakin) {
          secilenAlbum = enYakin
          guvenSeviyesi = 'orta'
        }
      }
    } else {
      secilenAlbum = sonuclar[0] || null
      guvenSeviyesi = 'dusuk'
    }

    const albumId = secilenAlbum?.id || null
    const sonuc = {
      spotifyAlbumId: albumId,
      guvenSeviyesi: albumId ? guvenSeviyesi : null,
      eslesenSanatci: secilenAlbum?.artists?.[0]?.name || null,
      guncellemeTarihi: FieldValue.serverTimestamp(),
    }
    await cacheRef.set(sonuc)
    return sonuc
  } catch (err) {
    const sonuc = { spotifyAlbumId: null, guncellemeTarihi: FieldValue.serverTimestamp() }
    await cacheRef.set(sonuc)
    return sonuc
  }
})

// --- Kulüp Etkinlik Hatırlatması ---------------------------------------
// Her gün Türkiye saatiyle 09:00'da çalışır, YARIN gerçekleşecek
// (gelecekEtkinlikler'deki) tüm etkinlikleri bulup katılımcı olarak
// işaretlenmiş kişilere bir hatırlatma bildirimi yollar. Etkinlik sayısı
// küçük bir topluluk için zaten çok az olduğundan (günde birkaç doküman
// okuması), tüm koleksiyonu çekip JS tarafında filtrelemek — özel bir
// composite index gerektiren bir sorgu kurmaktan daha basit ve güvenilir.
async function etkinlikHatirlatmasiGorevi() {
  const yarinBaslangic = new Date()
  yarinBaslangic.setDate(yarinBaslangic.getDate() + 1)
  yarinBaslangic.setHours(0, 0, 0, 0)
  const yarinBitis = new Date(yarinBaslangic)
  yarinBitis.setHours(23, 59, 59, 999)

  const snap = await db.collection('gelecekEtkinlikler').get()
  const yarinkiEtkinlikler = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((e) => {
      if (!e.tarih) return false
      const t = new Date(e.tarih)
      return t >= yarinBaslangic && t <= yarinBitis
    })

  for (const etkinlik of yarinkiEtkinlikler) {
    // v343: film/dizi incelemesi olan kulüp etkinliklerinde "katılacağım" diyen olmasa da
    // kulübün TÜM üyelerine hatırlatma gider (küçük kulüplerde kimse işaretlemiyordu).
    const filmMi = etkinlik.eserTmdbId && etkinlik.eserTur !== 'kitap'
    const uyeler = filmMi && etkinlik.topluluklId ? await topluluklarUyeUidleriGetir(etkinlik.topluluklId, null) : []
    const aliciUidler = [...new Set([...(etkinlik.katilacaklar || []), ...uyeler])]
    if (aliciUidler.length === 0) continue
    await bildirimleriYazVeGonder(aliciUidler, {
      tur: 'etkinlik_hatirlatma',
      baslik: filmMi ? `🎬 Yarın film incelemesi: ${etkinlik.eserBaslik || etkinlik.baslik}` : `⏰ Yarın: ${etkinlik.baslik}`,
      govde: filmMi
        ? `${etkinlik.topluluklAd || 'Kulüp'} buluşması yarın. İzlemediysen bugün tam zamanı; puanını ve ölçütlerini toplantıdan önce girebilirsin.`
        : etkinlik.topluluklAd
          ? `${etkinlik.topluluklAd} buluşması yarın`
          : 'Katılacağın bir etkinlik yarın',
      url: filmMi ? `/inceleme/${etkinlik.id}` : etkinlik.topluluklId ? `/topluluk/${etkinlik.topluluklId}` : '/etkinlikler',
    })
  }
}

// --- Gezi Planı Uçuş Check-in Hatırlatması ------------------------------
// Her gün 09:00'da (İstanbul saati), gidiş tarihi TAM 7 gün sonrası olan
// uçuşları bulup planın herkesine (sahip + ortak düzenleyenler) bildirim
// gönderiyor. Aynı uçuşa iki kez bildirim gitmesin diye uçuş nesnesine
// checkInBildirimGonderildi bayrağı yazılıyor — bu yüzden bulunan planlar
// TEK TEK updateDoc ile güncelleniyor (etkinlikHatirlatmasi'nden farklı
// olarak, o akış tekrarlanan bildirim riskini zaten "yarın" penceresiyle
// doğal olarak önlüyordu, burada 7 günlük sabit pencere olduğu için ayrı
// bir koruma gerekiyor).
// --- Platformlarda Yeni Eklenenler --------------------------------------
// TMDB'nin JustWatch verisinde "ne zaman eklendi" diye bir alan YOK — sadece
// "şu an mevcut mu" bilgisi var. Bu yüzden kendimiz takip ediyoruz: her gün,
// her platformun (popülerliğe göre ilk birkaç sayfasının) mevcut kataloğunu
// çekip bir önceki günün kaydıyla karşılıyoruz — dünde olmayıp bugün beliren
// ID'ler "yeni eklendi" sayılıyor. İLK ÇALIŞTIRMADA (önceki kayıt yoksa)
// hiçbir şey "yeni" sayılmıyor, sadece o günün kataloğu kaydediliyor —
// kıyaslayacak bir "dün" olmadan her şeyi "yeni" saymak yanlış olurdu.
//
// Platform listesi Platformlar.jsx'teki TANIDIK_PLATFORMLAR ile senkron
// tutulmalı — biri değişirse diğeri de güncellenmeli (iki ayrı kod tabanı
// -Vite/ESM frontend, Node/CJS functions- olduğu için paylaşılan tek bir
// dosyaları yok, elle senkron tutuyoruz).
const TAKIP_EDILEN_PLATFORM_ADLARI = ['Netflix', 'Amazon Prime Video', 'Disney Plus', 'Max', 'HBO Max', 'BluTV', 'Gain', 'MUBI', 'TOD', 'Apple TV', 'Apple TV+']
const TARANACAK_SAYFA_SAYISI = 10 // sayfa başı 20 sonuç → platform başına ~200 en popüler başlık

async function platformListesiGetir(apiKey) {
  const [filmRes, diziRes] = await Promise.all([
    fetch(`https://api.themoviedb.org/3/watch/providers/movie?api_key=${apiKey}&watch_region=TR`).then((r) => r.json()),
    fetch(`https://api.themoviedb.org/3/watch/providers/tv?api_key=${apiKey}&watch_region=TR`).then((r) => r.json()),
  ])
  const hepsi = [...(filmRes.results || []), ...(diziRes.results || [])]
  const benzersiz = new Map()
  hepsi.forEach((p) => {
    if (TAKIP_EDILEN_PLATFORM_ADLARI.some((ad) => p.provider_name.toLowerCase().includes(ad.toLowerCase()))) {
      if (!benzersiz.has(p.provider_id)) benzersiz.set(p.provider_id, p)
    }
  })
  return [...benzersiz.values()]
}

async function platformKataloguGetir(apiKey, providerId, tmdbTuru) {
  const sonuclar = []
  for (let sayfa = 1; sayfa <= TARANACAK_SAYFA_SAYISI; sayfa++) {
    const url = `https://api.themoviedb.org/3/discover/${tmdbTuru}?api_key=${apiKey}&language=tr-TR&sort_by=popularity.desc&page=${sayfa}&with_watch_providers=${providerId}&watch_region=TR&with_watch_monetization_types=flatrate`
    const res = await fetch(url)
    const data = await res.json()
    if (!data.results?.length) break
    sonuclar.push(...data.results)
    if (sayfa >= (data.total_pages || 1)) break
  }
  return sonuclar
}

async function platformYeniEklenenleriTespitEtGorevi() {
  const apiKey = TMDB_API_KEY.value()
  const platformlar = await platformListesiGetir(apiKey)

  for (const platform of platformlar) {
    for (const [tur, tmdbTuru] of [
      ['sinema', 'movie'],
      ['dizi', 'tv'],
    ]) {
      const katalog = await platformKataloguGetir(apiKey, platform.provider_id, tmdbTuru)
      const guncelIdler = katalog.map((k) => String(k.id))

      const snapshotRef = db.collection('platformKatalogSnapshot').doc(`${platform.provider_id}_${tur}`)
      const snapshotSnap = await snapshotRef.get()
      const oncekiIdler = snapshotSnap.exists ? snapshotSnap.data().idler || [] : null

      if (oncekiIdler) {
        const oncekiSet = new Set(oncekiIdler)
        const yeniIdler = guncelIdler.filter((id) => !oncekiSet.has(id))
        for (const yeniId of yeniIdler) {
          const eser = katalog.find((k) => String(k.id) === yeniId)
          await db.collection('platformYeniEklenenler').add({
            platformId: String(platform.provider_id),
            platformAdi: platform.provider_name,
            tur,
            disId: Number(yeniId),
            baslik: eser.title || eser.name || '',
            posterUrl: eser.poster_path ? `https://image.tmdb.org/t/p/w342${eser.poster_path}` : '',
            tespitTarihi: FieldValue.serverTimestamp(),
          })
        }
      }

      await snapshotRef.set({ idler: guncelIdler, guncellemeTarihi: FieldValue.serverTimestamp() })
    }
  }

  // Temizlik — "Son 30 Gün" gösterimi zaten sadece yakın tarihlileri
  // istiyor, 90 günden eski kayıtların kalıcı olarak durmasının hiçbir
  // faydası yok, sadece koleksiyonu sonsuza büyütüyor. Firestore toplu silme
  // işlemi başına en fazla 500 belge kabul ediyor, bu yüzden 400'lük
  // parçalar halinde siliniyor.
  const doksanGunOnce = new Date()
  doksanGunOnce.setDate(doksanGunOnce.getDate() - 90)
  const eskiKayitlarSnap = await db.collection('platformYeniEklenenler').where('tespitTarihi', '<', doksanGunOnce).get()
  const silinecekler = eskiKayitlarSnap.docs
  for (let i = 0; i < silinecekler.length; i += 400) {
    const parca = silinecekler.slice(i, i + 400)
    const batch = db.batch()
    parca.forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
}

// "Ne İzlesem?" (RastgeleOneriWidget) — ÖNCEDEN her tıklamada rastgele
// seçilen BİR dış listenin TÜM öğelerini okuyordu (Letterboxd 500 seçilirse
// 500 okuma, IMDb 250 seçilirse 250 okuma... tıklama başına). Dış listeler
// (Letterboxd 500, IMDb 250, NYT 100 Dizi vb.) pratikte SABİT içerik —
// kullanıcı "30 günde bir kontrol etsek yeter" dedi — bu yüzden artık TÜM
// dış listelerin TÜM öğeleri burada, ayda bir (+ istenince elle), TEK bir
// önbellek belgesine (onbellek/rastgeleOneriHavuzu) toplanıyor. İstemci
// (disariListeler.js: rastgeleEserGetir) artık tıklama başına SADECE 1
// belge okuyor — liste sayısından/boyutundan tamamen bağımsız.
async function rastgeleOneriHavuzunuDoldur() {
  const listelerSnap = await db.collection('disariListeler').get()
  const ogeler = []

  for (const listeBelge of listelerSnap.docs) {
    const liste = listeBelge.data()
    const tur = liste.tur === 'dizi' ? 'dizi' : 'sinema'
    const filmlerSnap = await db.collection('disariListeler').doc(listeBelge.id).collection('filmler').get()
    filmlerSnap.docs.forEach((d) => {
      const f = d.data()
      ogeler.push({
        id: d.id,
        tur,
        baslik: f.baslik || '',
        yil: f.yil || '',
        posterUrl: f.posterUrl || '',
        listeAdi: liste.ad || '',
      })
    })
  }

  await db.collection('onbellek').doc('rastgeleOneriHavuzu').set({
    ogeler,
    ogeSayisi: ogeler.length,
    guncellemeTarihi: FieldValue.serverTimestamp(),
  })

  return ogeler.length
}

// Ayda bir otomatik yenileme — dış listeler zaten nadiren değişiyor, 30
// günlük bir gecikme kabul edilebilir bir maliyet/tazelik dengesi.
async function rastgeleOneriHavuzunuGuncelleGorevi() {
  await rastgeleOneriHavuzunuDoldur()
}

// Yeni bir dış liste eklendiğinde/değiştirildiğinde 30 gün beklemeden elle
// tetiklemek için — Dış Listeler sayfasındaki "🔄 Öneri Havuzunu Şimdi
// Güncelle" düğmesi (sadece yöneticilere görünür) bunu çağırıyor.
exports.rastgeleOneriHavuzunuGuncelleManuel = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş yapman gerekiyor')
  const sayi = await rastgeleOneriHavuzunuDoldur()
  return { ogeSayisi: sayi }
})

// Yakında Gelecekler → otomatik geçiş. Her gün 06:00'da (platform tespitiyle
// aynı saatte), çıkış tarihi bugüne gelmiş ya da geçmiş duyuruları bulup,
// hedefTuru'ye göre doğru listeye (platformYeniEklenenler ya da
// dijitalYeniCikanlar) TAŞIYOR — aynı verileri yeni bir dokümana yazıp
// eskisini siliyor. Kullanıcı elle silmek zorunda kalmıyor, "Yakında
// Geliyor" listesi kendiliğinden temizleniyor ve içerik doğru yerde
// (platform sayfası / Dijitalde Yeni Çıkanlar) belirmeye devam ediyor.
async function yakindaGelenleriGecisYapGorevi() {
  const bugunISO = new Date().toISOString().slice(0, 10)
  const snap = await db.collection('yakindaGelecekler').where('cikisTarihi', '<=', bugunISO).get()

  for (const belge of snap.docs) {
    const k = belge.data()
    if (k.hedefTuru === 'platform') {
      await db.collection('platformYeniEklenenler').add({
        platformId: k.platformId,
        platformAdi: k.platformAdi,
        tur: k.tur,
        disId: k.disId,
        baslik: k.baslik,
        posterUrl: k.posterUrl,
        tespitTarihi: FieldValue.serverTimestamp(),
      })
    } else if (k.hedefTuru === 'dijital') {
      await db.collection('dijitalYeniCikanlar').add({
        tur: k.tur,
        disId: k.disId,
        baslik: k.baslik,
        alt: '',
        posterUrl: k.posterUrl,
        not: '',
        platformEtiketi: '💻 Dijital',
        ekleyenId: k.ekleyenId,
        ekleyenAdi: k.ekleyenAdi,
        tarih: FieldValue.serverTimestamp(),
      })
    }
    // hedefTuru === 'sinema' ise hiçbir yere taşınmıyor — vizyon tarihi
    // geçince bu kaydın işi bitmiş demektir, "Sinemaya Yeni Çıkanlar" diye
    // bir liste yok. Film daha sonra bir platforma/dijitale gelirse, o
    // ayrı, kendi tarihiyle yeni bir "Yakında Geliyor" kaydı olarak elle
    // eklenmesi gerekiyor — otomatik bağlanmıyor.
    await belge.ref.delete()
  }
}

async function geziUcusCheckInHatirlatmasiGorevi() {
  const hedefGunBaslangic = new Date()
  hedefGunBaslangic.setDate(hedefGunBaslangic.getDate() + 7)
  hedefGunBaslangic.setHours(0, 0, 0, 0)
  const hedefGunBitis = new Date(hedefGunBaslangic)
  hedefGunBitis.setHours(23, 59, 59, 999)

  const snap = await db.collection('geziPlanlari').get()

  for (const belge of snap.docs) {
    const plan = belge.data()
    const ucuslar = plan.ucuslar || []
    let degisiklikVarMi = false

    for (const ucus of ucuslar) {
      if (ucus.checkInBildirimGonderildi || !ucus.gidisTarihSaat) continue
      const gidis = new Date(ucus.gidisTarihSaat)
      if (gidis < hedefGunBaslangic || gidis > hedefGunBitis) continue

      const aliciUidler = [plan.sahipId, ...(plan.ortakDuzenleyenler || [])].filter(Boolean)
      await bildirimleriYazVeGonder(aliciUidler, {
        tur: 'gezi_ucus_checkin',
        baslik: `✈️ Check-in zamanı yaklaşıyor`,
        govde: `${plan.baslik} — ${ucus.havayolu} uçuşuna bir hafta kaldı, check-in'i unutma`,
        url: `/gezi-plani/${belge.id}`,
      })
      ucus.checkInBildirimGonderildi = true
      degisiklikVarMi = true
    }

    if (degisiklikVarMi) {
      await belge.ref.update({ ucuslar })
    }
  }
}

// ortakDuzenleyenler dizisine YENİ eklenen kişi(ler) — genelde tek seferde
// bir kişi — plana davet edildiğine dair bildirim alır. Diziyi öncesi/
// sonrasıyla karşılaştırıp sadece FARKI (yeni eklenenleri) bildiriyoruz ki
// var olan ortak düzenleyicilere her güncellemede tekrar bildirim gitmesin.
exports.geziPlaniPaylasimBildirimi = onDocumentUpdated('geziPlanlari/{planId}', async (event) => {
  const onceki = event.data.before.data()
  const sonraki = event.data.after.data()
  const oncekiListe = new Set(onceki.ortakDuzenleyenler || [])
  const yeniEklenenler = (sonraki.ortakDuzenleyenler || []).filter((uid) => !oncekiListe.has(uid))
  if (yeniEklenenler.length === 0) return

  await bildirimleriYazVeGonder(yeniEklenenler, {
    tur: 'gezi_plani_paylasim',
    baslik: '🗺️ Bir gezi planına eklendin',
    govde: `${sonraki.sahipAdi || 'Biri'}, "${sonraki.baslik}" planına seni ekledi`,
    url: `/gezi-plani/${event.params.planId}`,
  })
})

// --- Kitap İstek Bildirimi -----------------------------------------------
// Biri "Şu kitabı arıyorum" isteği oluşturunca, o kitabı "Kitaplığımda"
// işaretlemiş herkese anında bildirim gidiyor — ayrı bir "bende var" akışına
// gerek kalmadan, zaten var olan Kitaplığım verisi üzerinden otomatik
// eşleştirme. rafOgeleri'nde ozelTur denormalize edildiği için (bkz.
// src/utils/raf.js) tek sorguda, ekstra bir join olmadan çalışıyor.
exports.kitapIstegiBildirimi = onDocumentCreated('kitapIstekleri/{istekId}', async (event) => {
  const istek = event.data.data()
  const sahiplerSnap = await db
    .collection('rafOgeleri')
    .where('disId', '==', istek.disId)
    .where('ozelTur', '==', 'kitapligim')
    .get()

  const sahipUidler = [...new Set(sahiplerSnap.docs.map((d) => d.data().kullaniciId))].filter((uid) => uid !== istek.isteyenId)
  if (sahipUidler.length === 0) return

  await bildirimleriYazVeGonder(sahipUidler, {
    tur: 'kitap_istegi',
    baslik: '📖 Kitaplığındaki bir kitap aranıyor',
    govde: `${istek.isteyenAdi}, sahip olduğun "${istek.baslik}" kitabını arıyor`,
    url: `/kitap-istekleri`,
  })
})

// v2 — İade tarihi hatırlatması. Her gün 09:00'da, iade tarihine TAM 1 gün
// kalan (yarına düşen) ödünç kayıtlarını bulup ödünç alan kişiye hatırlatma
// gönderiyor. Gezi Planı'ndaki uçuş check-in hatırlatmasıyla aynı kalıp —
// aynı gün tekrar bildirim gitmesin diye iadeHatirlatmaGonderildi bayrağı
// kullanılıyor.
async function kitapIadeHatirlatmasiGorevi() {
  const yarin = new Date()
  yarin.setDate(yarin.getDate() + 1)
  const yarinISO = yarin.toISOString().slice(0, 10)

  const snap = await db
    .collection('kitapIstekleri')
    .where('durum', '==', 'oduncte')
    .where('iadeTarihi', '==', yarinISO)
    .get()

  for (const belge of snap.docs) {
    const istek = belge.data()
    if (istek.iadeHatirlatmaGonderildi) continue

    await bildirimleriYazVeGonder([istek.isteyenId], {
      tur: 'kitap_iade_hatirlatma',
      baslik: '📖 İade zamanı yaklaşıyor',
      govde: `"${istek.baslik}" kitabını yarın ${istek.oduncVerenAdi}'e iade etmeyi unutma`,
      url: `/kitap-istekleri`,
    })
    await belge.ref.update({ iadeHatirlatmaGonderildi: true })
  }
}

// --- Ödül Tahmin Kilidi Hatırlatması -------------------------------------
// Her gün 09:00'da, tören tarihine TAM 3 gün kalan ve henüz kilitlenmemiş
// (kilitli:false) sezonları bulup, o sezona en az bir tahmin girmiş
// herkese "tahminlerini tamamla, kilit yaklaşıyor" hatırlatması gönderiyor.
// Aynı sezon için iki kez bildirim gitmesin diye tahminHatirlatmaGonderildi
// bayrağı kullanılıyor — Gezi Planı uçuş hatırlatmasıyla aynı kalıp.
async function odulTahminHatirlatmasiGorevi() {
  const ucGunSonra = new Date()
  ucGunSonra.setDate(ucGunSonra.getDate() + 3)
  const ucGunSonraISO = ucGunSonra.toISOString().slice(0, 10)

  const snap = await db.collection('oscarSezonlari').where('kilitli', '==', false).get()

  for (const belge of snap.docs) {
    const sezon = belge.data()
    if (sezon.tahminHatirlatmaGonderildi) continue
    if (!sezon.torenTarihi || sezon.torenTarihi.slice(0, 10) !== ucGunSonraISO) continue

    const tahminSnap = await db.collection('oscarTahminleri').where('sezonId', '==', belge.id).get()
    const kullaniciIdler = [...new Set(tahminSnap.docs.map((d) => d.data().kullaniciId))]
    if (kullaniciIdler.length === 0) continue

    await bildirimleriYazVeGonder(kullaniciIdler, {
      tur: 'odul_tahmin_hatirlatma',
      baslik: '🏆 Tahmin kilidi yaklaşıyor',
      govde: `${sezon.ad} 3 gün sonra — eksik kategorilerin varsa tahminlerini tamamlamayı unutma`,
      url: `/odul-toreni`,
    })
    await belge.ref.update({ tahminHatirlatmaGonderildi: true })
  }
}

// Dizi Bölüm Hatırlatması — her gün 09:00'da, "izliyorum"/"izleyeceğim"
// işaretlenmiş dizilerin bir sonraki bölümü bugün ya da yarınsa hatırlatma
// gönderiyor. TMDB isteklerini boşa harcamamak için her dizi (disId) için
// TEK sorgu yapılıyor — o diziyi izleyen/izleyecek olan HERKESE aynı
// sonuçla bildirim gönderiliyor, kullanıcı başına ayrı TMDB isteği yok.
async function diziBolumHatirlatmasiGorevi() {
  const apiKey = TMDB_API_KEY.value()
  const snap = await db.collection('izlenecekler').where('tur', '==', 'dizi').where('durum', 'in', ['okunuyor', 'planlanan']).get()

  const diziBasinaKullanicilar = new Map()
  snap.docs.forEach((d) => {
    const veri = d.data()
    if (!diziBasinaKullanicilar.has(veri.disId)) diziBasinaKullanicilar.set(veri.disId, { baslik: veri.baslik, kullaniciIdler: [] })
    diziBasinaKullanicilar.get(veri.disId).kullaniciIdler.push(veri.kullaniciId)
  })

  const bugunISO = new Date().toISOString().slice(0, 10)
  const yarin = new Date()
  yarin.setDate(yarin.getDate() + 1)
  const yarinISO = yarin.toISOString().slice(0, 10)

  for (const [disId, bilgi] of diziBasinaKullanicilar) {
    try {
      const res = await fetch(`https://api.themoviedb.org/3/tv/${disId}?api_key=${apiKey}&language=tr-TR`)
      if (!res.ok) continue
      const data = await res.json()
      const bolum = data.next_episode_to_air
      if (!bolum?.air_date) continue

      let zamanIfadesi = null
      if (bolum.air_date === bugunISO) zamanIfadesi = 'bugün'
      else if (bolum.air_date === yarinISO) zamanIfadesi = 'yarın'
      if (!zamanIfadesi) continue

      await bildirimleriYazVeGonder([...new Set(bilgi.kullaniciIdler)], {
        tur: 'dizi_bolum_hatirlatma',
        baslik: '📺 Yeni bölüm geliyor',
        govde: `${bilgi.baslik} — S${bolum.season_number}B${bolum.episode_number} ${zamanIfadesi} yayınlanıyor`,
        url: `/dizi/${disId}`,
      })
    } catch {
      // Tek bir dizinin TMDB isteği başarısız olursa diğerlerini etkilemesin.
    }
  }
}

// --- Instagram Gömme --------------------------------------------------
// 15 Haziran 2026'dan beri Meta'nın oEmbed uç noktası TOKEN GEREKTİRMİYOR
// (2020-2026 arası zorunluydu, kaldırıldı) — yine de tarayıcıdan doğrudan
// çağırmıyoruz çünkü graph.facebook.com rastgele origin'lerden gelen
// isteklere CORS izni vermiyor. Bu fonksiyon sadece bir vekil (proxy):
// herkese açık bir Instagram gönderisinin gömme HTML'ini alıp döndürüyor,
// hiçbir gizli anahtar/secret gerekmiyor.
exports.instagramGom = onCall(async (request) => {
  const { url } = request.data || {}
  if (!url || !url.includes('instagram.com')) {
    throw new HttpsError('invalid-argument', 'Geçerli bir Instagram gönderi linki gerekli')
  }
  // hidecaption=true: açıklama/hashtag/yorum kutusu bloğunu kaldırıyor —
  // sitedeki kart tasarımına göre bu, dikeyde çok yer kaplıyordu.
  // maxwidth=400: gömülen kartın genişliğini küçültüyor (varsayılan çok
  // geniş), boyu da orantılı küçülüyor. İkisi de Instagram'ın resmi,
  // desteklenen oEmbed parametreleri.
  const oembedUrl = `https://graph.facebook.com/v25.0/instagram_oembed?url=${encodeURIComponent(url)}&omitscript=false&hidecaption=true&maxwidth=400`
  const res = await fetch(oembedUrl)
  if (!res.ok) throw new HttpsError('unavailable', 'Bu gönderi bulunamadı — herkese açık ve doğru bir Instagram linki olduğundan emin ol')
  const veri = await res.json()
  return { html: veri.html, yazarAdi: veri.author_name || '' }
})

// X (Twitter) oEmbed — instagramGom/youtubeGom ile aynı mantık. X'in resmi
// oEmbed uç noktası (publish.x.com) de API anahtarı gerektirmiyor, ücretsiz
// ve kotasız — X'in kilitli/ücretli olan asıl Data API'siyle (arama, zaman
// tüneli çekme vb.) KARIŞTIRILMAMALI, bu farklı, herkese açık bir servis.
exports.twitterGom = onCall(async (request) => {
  const { url } = request.data || {}
  if (!url || !/(twitter\.com|x\.com)/.test(url)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir X (Twitter) gönderi linki gerekli')
  }
  const oembedUrl = `https://publish.x.com/oembed?url=${encodeURIComponent(url)}&omit_script=true`
  const res = await fetch(oembedUrl)
  if (!res.ok) throw new HttpsError('unavailable', 'Bu gönderi bulunamadı — herkese açık ve doğru bir X linki olduğundan emin ol')
  const veri = await res.json()
  return { html: veri.html, yazarAdi: veri.author_name || '' }
})

// YouTube oEmbed — aynı mantık, farklı platform. YouTube'un oEmbed uç
// noktası API ANAHTARI GEREKTİRMİYOR (arama gibi kotalı bir YouTube Data
// API v3 işlemi değil) — bu yüzden burada da tamamen ücretsiz ve sınırsız.
// Video başlığı, kanal adı ve embed HTML'i dönüyor.
exports.youtubeGom = onCall(async (request) => {
  const { url } = request.data || {}
  if (!url || !/(youtube\.com|youtu\.be)/.test(url)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir YouTube video linki gerekli')
  }
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
  const res = await fetch(oembedUrl)
  if (!res.ok) throw new HttpsError('unavailable', 'Bu video bulunamadı — herkese açık ve doğru bir YouTube linki olduğundan emin ol')
  const veri = await res.json()
  return { html: veri.html, baslik: veri.title || '', kanalAdi: veri.author_name || '', thumbnailUrl: veri.thumbnail_url || '' }
})

// Storytel'in yukarıdaki gom fonksiyonlarının aksine resmi bir oEmbed uç
// noktası YOK (araştırdık, bkz. storytelKitaplari.js başındaki not) — bu
// yüzden bu fonksiyon gerçek bir sayfa kazıma (scraping): kullanıcının
// elle yapıştırdığı TEK bir herkese açık kitap sayfasının HTML'ini sunucu
// tarafında çekip (CORS'u aşmak için, tarayıcıdan direkt çekilemiyor),
// içindeki süre/puan/seslendiren/kategori bilgisini çıkarıyor. Ne bir
// hesaba giriş yapıyor, ne toplu tarama yapıyor, ne de indirilebilir
// içeriğe (ses/e-kitap dosyası) dokunuyor — sadece herkesin tarayıcıda
// zaten gördüğü metni okuyor. Storytel Next.js kullandığı için önce
// sayfanın kendi __NEXT_DATA__ JSON'ını (varsa) okumayı deniyoruz — bu,
// görünen metni regex'lemekten çok daha sağlam. O da yoksa/beklenen
// alanları içermiyorsa, sayfadaki Türkçe etiketlere (Süre, Seslendiren,
// puanlama, Kategori) dayanan bir metin taramasına düşüyoruz. İkisi de
// Storytel sayfa yapısını değiştirirse bozulabilir — bu yüzden çekilen
// alanlar sadece bir ÖN DOLDURMA, kullanıcı kaydetmeden önce görüp
// düzeltebiliyor (bkz. EserSayfasi.jsx).
exports.storytelKitapBilgisiGetir = onCall(async (request) => {
  const { url } = request.data || {}
  if (!url || !/^https:\/\/www\.storytel\.com\/[a-z]{2}\/books\//.test(url)) {
    throw new HttpsError('invalid-argument', 'Geçerli bir Storytel kitap sayfası linki gerekli (storytel.com/.../books/...)')
  }

  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Seyirdefteri/1.0)' } })
  if (!res.ok) throw new HttpsError('unavailable', 'Bu sayfa alınamadı — linki kontrol et')
  const html = await res.text()

  const sonuc = { sure: '', puan: null, puanlamaSayisi: null, seslendiren: '', kategori: '' }

  // 1) __NEXT_DATA__ JSON'ı varsa, içinde muhtemel alan adlarını (Storytel
  // bunları değiştirebilir, bu yüzden birden fazla olası isim deniyoruz)
  // ağaçta arayarak buluyoruz — tam yol/şema bilinmediği için basit,
  // rekürsif bir "anahtar adına göre ilk eşleşmeyi bul" taraması.
  const nextDataEslesme = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
  if (nextDataEslesme) {
    try {
      const veri = JSON.parse(nextDataEslesme[1])
      const anahtarlaAra = (obj, anahtarlar, derinlik = 0) => {
        if (!obj || typeof obj !== 'object' || derinlik > 6) return undefined
        for (const k of Object.keys(obj)) {
          if (anahtarlar.includes(k) && obj[k] != null && obj[k] !== '') return obj[k]
        }
        for (const k of Object.keys(obj)) {
          const bulunan = anahtarlaAra(obj[k], anahtarlar, derinlik + 1)
          if (bulunan !== undefined) return bulunan
        }
        return undefined
      }
      const uzunlukSaniye = anahtarlaAra(veri, ['length', 'lengthInSeconds', 'durationInSeconds'])
      if (typeof uzunlukSaniye === 'number' && uzunlukSaniye > 0) {
        const saat = Math.floor(uzunlukSaniye / 3600)
        const dk = Math.round((uzunlukSaniye % 3600) / 60)
        sonuc.sure = `${saat}sa ${dk}dk`
      }
      const puan = anahtarlaAra(veri, ['rating', 'averageRating', 'ratingAverage'])
      if (typeof puan === 'number') sonuc.puan = puan
      const puanSayisi = anahtarlaAra(veri, ['ratingsCount', 'numberOfRatings', 'reviewCount'])
      if (typeof puanSayisi === 'number') sonuc.puanlamaSayisi = puanSayisi
      const seslendirenler = anahtarlaAra(veri, ['narrators', 'narrator'])
      if (Array.isArray(seslendirenler)) {
        sonuc.seslendiren = seslendirenler.map((n) => (typeof n === 'string' ? n : n?.name)).filter(Boolean).join(', ')
      } else if (typeof seslendirenler === 'string') {
        sonuc.seslendiren = seslendirenler
      }
      const kategoriler = anahtarlaAra(veri, ['categories', 'category'])
      if (Array.isArray(kategoriler)) {
        sonuc.kategori = kategoriler.map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean).join(', ')
      } else if (typeof kategoriler === 'string') {
        sonuc.kategori = kategoriler
      }
    } catch {
      // JSON parse edilemedi, aşağıdaki metin taramasına düşülecek
    }
  }

  // 2) Eksik kalan alanlar için sayfanın ham HTML'indeki yapısal ipuçlarına
  // (href kalıpları) dayalı yedek tarama — görünen metnin tam sırasına
  // bağımlı "şu etiketten sonraki kelime" tahminlerinden daha sağlam,
  // çünkü Storytel'in kendi link yapısına (/narrators/, /categories/)
  // dayanıyor, kitaba özel metne değil.
  if (!sonuc.seslendiren) {
    const seslendirenLinkleri = [...html.matchAll(/<a[^>]*href="[^"]*\/narrators\/[^"]*"[^>]*>([^<]+)<\/a>/gi)]
    if (seslendirenLinkleri.length > 0) sonuc.seslendiren = [...new Set(seslendirenLinkleri.map((m) => m[1].trim()))].join(', ')
  }
  if (!sonuc.kategori) {
    const kategoriLinkleri = [...html.matchAll(/<a[^>]*href="[^"]*\/categories\/[^"]*"[^>]*>([^<]+)<\/a>/gi)]
    if (kategoriLinkleri.length > 0) sonuc.kategori = [...new Set(kategoriLinkleri.map((m) => m[1].trim()))].join(', ')
  }

  const duzMetin = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  if (!sonuc.sure) {
    const sureEslesme = duzMetin.match(/Süre\s*(\d+)\s*Sa\s*(\d+)\s*dk/i)
    if (sureEslesme) sonuc.sure = `${sureEslesme[1]}sa ${sureEslesme[2]}dk`
  }
  if (sonuc.puan == null || sonuc.puanlamaSayisi == null) {
    const puanEslesme = duzMetin.match(/(\d[\d.,]*)\s*puanlama\D{0,20}?([0-5][.,]\d)/i)
    if (puanEslesme) {
      sonuc.puanlamaSayisi = sonuc.puanlamaSayisi ?? Number(puanEslesme[1].replace(/[.,]/g, ''))
      sonuc.puan = sonuc.puan ?? Number(puanEslesme[2].replace(',', '.'))
    }
  }

  return sonuc
})

// --- Kapak Toplu Doldurma (tek seferlik bakım aracı) ----------------------
// KitapKatalogBakimi.jsx'teki "🔄 Yeniden Dene" her kitap için tek tek
// tıklamayı gerektiriyor. Bu fonksiyon posterUrl'ü boş olan TÜM kitap
// kayıtlarını tarayıp Open Library'yi (önce ISBN, sonra başlık+yazar)
// dener — utils/openLibrary.js ile aynı iki katmanlı mantığın admin SDK'ya
// taşınmış, basitleştirilmiş hali (work/description kısmı atlandı, burada
// sadece kapak aranıyor). Bulduğu kapağı hem kitabın kendi kaydına hem de
// onu önceden kapaksız kopyalamış olabilecek izlenecekler/tavsiyeler/
// storytelKitaplari kayıtlarına da yazıyor — EserSayfasi.jsx'teki tekil
// düzenleme senkronizasyonuyla (tavsiyePosterleriniSenkronizeEt vb.) aynı
// prensip, burada toplu ve admin SDK ile.
//
// İDEMPOTENT: sadece HÂLÂ kapaksız olanlara dokunuyor, tekrar tekrar
// çalıştırmak güvenli — kuyruk büyükse birkaç kez çalıştırıp devam
// edilebilir (dönen "sinirlandiMi" alanı bunu işaret ediyor).
// Open Library, kimliksiz (User-Agent'sız) istekleri — özellikle bulut
// sağlayıcılarından (Cloud Functions gibi) gelenleri — çok daha agresif
// rate-limit'liyor/engelliyor. Tarayıcıdan giden istekler (openLibrary.js,
// kullanıcının kendi tarayıcısında çalışıyor) gerçek bir tarayıcı User-Agent'ı
// taşıdığı için bu sorunu hiç yaşamıyor — bu yüzden "yazar sayfasından tek
// tek eklerken kapak buluyor ama toplu araç bulamıyor" farkı ortaya çıkıyor.
const OPEN_LIBRARY_BASLIKLARI = { 'User-Agent': 'Seyirdefteri/1.0 (+https://seyirdefteri.net; kitap kapagi arama)' }

async function openLibraryKapakIsbnIle(isbn) {
  try {
    const res = await fetch(`https://openlibrary.org/isbn/${isbn}.json`, { headers: OPEN_LIBRARY_BASLIKLARI })
    if (!res.ok) {
      console.warn(`Open Library ISBN ${isbn} — HTTP ${res.status}`)
      return ''
    }
    const data = await res.json()
    const kapakId = data.covers?.[0]
    return kapakId ? `https://covers.openlibrary.org/b/id/${kapakId}-L.jpg` : ''
  } catch (err) {
    console.warn(`Open Library ISBN ${isbn} — istek başarısız:`, err.message)
    return ''
  }
}

async function openLibraryKapakBaslikIle(baslik, yazar) {
  if (!baslik) return ''
  try {
    const parcalar = [`title=${encodeURIComponent(baslik)}`]
    if (yazar) parcalar.push(`author=${encodeURIComponent(yazar.split(',')[0])}`)
    const res = await fetch(`https://openlibrary.org/search.json?${parcalar.join('&')}&limit=5`, { headers: OPEN_LIBRARY_BASLIKLARI })
    if (!res.ok) {
      console.warn(`Open Library başlık araması "${baslik}" — HTTP ${res.status}`)
      return ''
    }
    const data = await res.json()
    const eslesen = (data.docs || []).find((d) => d.cover_i)
    return eslesen?.cover_i ? `https://covers.openlibrary.org/b/id/${eslesen.cover_i}-L.jpg` : ''
  } catch (err) {
    console.warn(`Open Library başlık araması "${baslik}" — istek başarısız:`, err.message)
    return ''
  }
}

function beklet(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

exports.kitapKapaklariniTopluDoldur = onCall({ timeoutSeconds: 540 }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Giriş yapman gerekiyor')

  const veriSinirlama = Math.min(Number(request.data?.limit) || 300, 300)
  const snap = await db.collection('kitaplar').where('posterUrl', '==', '').limit(veriSinirlama).get()
  const sonuc = { taranan: snap.size, bulunan: 0, bulunamayan: 0, hatali: [], sinirlandiMi: snap.size === veriSinirlama }

  for (const belge of snap.docs) {
    const veri = belge.data()
    const isbn = veri.isbn13 || veri.isbn10
    try {
      let posterUrl = isbn ? await openLibraryKapakIsbnIle(isbn) : ''
      if (!posterUrl) posterUrl = await openLibraryKapakBaslikIle(veri.baslik, veri.yazar)

      if (posterUrl) {
        await belge.ref.update({ posterUrl })
        sonuc.bulunan++

        const [izlenecekSnap, tavsiyeSnap, storytelSnap] = await Promise.all([
          db.collection('izlenecekler').where('tur', '==', 'kitap').where('disId', '==', belge.id).get(),
          db.collection('tavsiyeler').where('tur', '==', 'kitap').where('disId', '==', belge.id).get(),
          db.collection('storytelKitaplari').doc(belge.id).get(),
        ])
        await Promise.all(izlenecekSnap.docs.filter((d) => !d.data().posterUrl).map((d) => d.ref.update({ posterUrl }).catch(() => {})))
        await Promise.all(tavsiyeSnap.docs.filter((d) => !d.data().posterUrl).map((d) => d.ref.update({ posterUrl }).catch(() => {})))
        if (storytelSnap.exists && !storytelSnap.data().posterUrl) {
          await storytelSnap.ref.update({ posterUrl }).catch(() => {})
        }
      } else {
        sonuc.bulunamayan++
      }
    } catch (err) {
      sonuc.hatali.push({ id: belge.id, hata: err.message })
    }

    // Open Library'yi art arda çok sayıda istekle boğmamak için küçük bir
    // bekleme — nazik davranmak, IP'nin geçici sınırlanmasından (rate
    // limit) daha değerli.
    await beklet(300)
  }

  return sonuc
})

// ---------------------------------------------------------------------------
// 🎬 Sinema Odası (site içi görüntülü toplantı) — Daily.co
// ---------------------------------------------------------------------------
// Her etkinliğin kendi ÖZEL (private) Daily odası olur: sd-<etkinlikId>.
// Odaya yalnızca bu fonksiyonun ürettiği kişiye özel giriş anahtarıyla
// (meeting token) girilir; anahtar tarayıcıya inmeyen DAILY_API_KEY ile imzalanır.
// - Yalnızca topluluk üyeleri (ve kurucu) girebilir.
// - Moderatör: etkinliği açan kişi, topluluk kurucusu ya da "moderator" rolündeki üye.
//   Moderatör Daily'de "owner" olur (susturma, çıkarma vb.).
// - Üyeler etkinlik saatinden 3 saat önce ile 8 saat sonrası arasında girebilir;
//   moderatör her zaman (deneme için) girebilir.
// - Kayıt (recording) kapalı. Oda ve anahtar 4 saat sonra kendiliğinden kapanır.
const DAILY_API_KEY = defineSecret('DAILY_API_KEY')
const DAILY_API = 'https://api.daily.co/v1'
const ODA_SURESI_SN = 4 * 60 * 60

async function dailyIstek(apiKey, yol, { method = 'GET', govde } = {}) {
  const res = await fetch(`${DAILY_API}${yol}`, {
    method,
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: govde ? JSON.stringify(govde) : undefined,
  })
  const veri = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, veri }
}

exports.toplantiGirisi = onCall({ secrets: [DAILY_API_KEY] }, async (request) => {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş yapmalısın.')
  const etkinlikId = String(request.data?.etkinlikId || '')
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(etkinlikId)) throw new HttpsError('invalid-argument', 'Geçersiz etkinlik.')

  const eSnap = await db.collection('gelecekEtkinlikler').doc(etkinlikId).get()
  if (!eSnap.exists) throw new HttpsError('not-found', 'Etkinlik bulunamadı.')
  const etkinlik = eSnap.data()
  if (!etkinlik.topluluklId) throw new HttpsError('failed-precondition', 'Bu etkinlik bir topluluğa bağlı değil.')

  const [tSnap, uyeSnap, profilSnap] = await Promise.all([
    db.collection('topluluklar').doc(etkinlik.topluluklId).get(),
    db.collection('topluluklar').doc(etkinlik.topluluklId).collection('uyeler').doc(uid).get(),
    db.collection('kullanicilar').doc(uid).get(),
  ])
  const kurucuMu = tSnap.exists && tSnap.data().kurucuId === uid
  if (!uyeSnap.exists && !kurucuMu) throw new HttpsError('permission-denied', 'Sinema odası yalnızca topluluk üyelerine açık.')
  const moderatorMu = kurucuMu || etkinlik.olusturanId === uid || (uyeSnap.exists && uyeSnap.data().rol === 'moderator')

  const simdi = Date.now()
  const baslangic = etkinlik.tarih ? new Date(etkinlik.tarih).getTime() : NaN
  if (!moderatorMu && Number.isFinite(baslangic)) {
    if (simdi < baslangic - 3 * 3600e3) throw new HttpsError('failed-precondition', 'Oda, etkinlikten 3 saat önce açılır.')
    if (simdi > baslangic + 8 * 3600e3) throw new HttpsError('failed-precondition', 'Bu etkinliğin odası kapandı.')
  }

  const apiKey = String(DAILY_API_KEY.value() || '').trim()
  if (!apiKey) throw new HttpsError('failed-precondition', 'Video servisi anahtarı tanımlı değil.')
  const odaAdi = `sd-${etkinlikId}`.slice(0, 60)
  const exp = Math.floor(simdi / 1000) + ODA_SURESI_SN
  const ozellikler = {
    exp,
    eject_at_room_exp: true,
    max_participants: 25,
    enable_chat: true,
    enable_screenshare: true,
    enable_prejoin_ui: true,
    // Yankıyı azaltmak için herkes odaya mikrofonu KAPALI girer; konuşurken açar.
    start_audio_off: true,
    lang: 'tr',
  }

  // Oda varsa süresini uzat; yoksa (ya da süresi dolduğu için "yok" sayılıyorsa) oluştur.
  let oda = await dailyIstek(apiKey, `/rooms/${odaAdi}`, { method: 'POST', govde: { properties: ozellikler } })
  if (!oda.ok) {
    oda = await dailyIstek(apiKey, '/rooms', { method: 'POST', govde: { name: odaAdi, privacy: 'private', properties: ozellikler } })
  }
  if (!oda.ok || !oda.veri?.url) {
    console.error('Daily oda hatası', oda.status, JSON.stringify(oda.veri))
    const neden = oda.status === 401 ? 'video servisi anahtarı geçersiz' : oda.veri?.info || oda.veri?.error || `kod ${oda.status}`
    throw new HttpsError('unavailable', `Toplantı odası açılamadı (${neden}).`)
  }

  const p = profilSnap.exists ? profilSnap.data() : {}
  const ad = (p.gorunumTercihi === 'kullaniciAdi' && p.kullaniciAdi) || p.adSoyad || 'Üye'
  const jeton = await dailyIstek(apiKey, '/meeting-tokens', {
    method: 'POST',
    govde: {
      properties: {
        room_name: odaAdi,
        user_name: String(ad).slice(0, 60),
        user_id: uid,
        is_owner: moderatorMu,
        exp,
        eject_at_token_exp: true,
        lang: 'tr',
      },
    },
  })
  if (!jeton.ok || !jeton.veri?.token) {
    console.error('Daily token hatası', jeton.status, JSON.stringify(jeton.veri))
    throw new HttpsError('unavailable', `Giriş anahtarı üretilemedi (${jeton.veri?.info || jeton.veri?.error || `kod ${jeton.status}`}).`)
  }

  return { url: oda.veri.url, token: jeton.veri.token, moderatorMu, bitisMs: exp * 1000 }
})

// ---------------------------------------------------------------------------
// 📺 Stremio / Nuvio katalog eklentisi (v2 — okuma maliyeti düşürülmüş)
// ---------------------------------------------------------------------------
// Adres: https://seyirdefteri.net/stremio/<anahtar>/manifest.json  (Vercel → bu fonksiyon)
// Kataloglar: Dijitalde Yeni Çıkanlar · Platformlarda Yeni (son 30 gün, platform başına raf) ·
// İzleyeceklerim · Listelerim · Dış listeler · Oscar adayları. YALNIZCA KATALOG (ad, afiş, yıl).
//
// MALİYET NOTU: Stremio/Nuvio ana ekranı her raf için ayrı istek atar ve bunu sık tekrarlar.
// v1 her istekte tüm katalog listesini ve rafın tüm öğelerini Firestore'dan yeniden okuyordu
// (ana ekran başına binlerce okuma). v2'de:
//   • Raf isteği katalog listesini KURMAZ; raf kimliğinden kaynağı doğrudan çözer.
//   • Rafların hazır içerikleri (IMDb kimlikleriyle) önbelleğe alınır: önce fonksiyon belleği,
//     sonra tek bir Firestore belgesi (stremioOnbellek/…). Ortak raflar herkes için ortaktır.
//       ortak raflar 6 saat (dijital/platform 3 saat), kişisel raflar 15 dk, manifest 30 dk–3 saat.
//   • Yanıtlara uzun HTTP önbellek başlıkları eklenir (uygulama ve Vercel CDN tekrar sormasın).
// Böylece bir raf isteği çoğunlukla 0–2 okumaya iner.
const { onRequest } = require('firebase-functions/v2/https')
const STREMIO_SAYFA = 100
const DK = 60 * 1000

function stremioTipi(tur) {
  return tur === 'dizi' ? 'series' : tur === 'sinema' || tur === 'film' || !tur ? 'movie' : null
}

// --- İki katmanlı önbellek: bellek (aynı fonksiyon örneği) + Firestore belgesi ---
const bellek = new Map()
async function onbellekli(anahtar, sureMs, uret) {
  const simdi = Date.now()
  const b = bellek.get(anahtar)
  if (b && b.bitis > simdi) return b.veri
  const ref = db.collection('stremioOnbellek').doc(anahtar.replace(/\//g, '_').slice(0, 1400))
  let eski = null
  try {
    const s = await ref.get()
    if (s.exists) {
      const d = s.data()
      eski = d.veri
      if (d.bitis > simdi) {
        bellek.set(anahtar, { veri: d.veri, bitis: Math.min(d.bitis, simdi + sureMs) })
        return d.veri
      }
    }
  } catch (e) {
    console.warn('stremio önbellek okunamadı', anahtar, e.message)
  }
  try {
    const veri = await uret()
    bellek.set(anahtar, { veri, bitis: simdi + sureMs })
    ref.set({ veri, bitis: simdi + sureMs, guncelleme: FieldValue.serverTimestamp() }).catch(() => {})
    return veri
  } catch (e) {
    if (eski) return eski // hata olursa eski (bayat) içeriği ver
    throw e
  }
}

// TMDB → IMDb eşlemesi (tmdbImdbEslesme'de kalıcı; yalnızca raf yeniden kurulurken okunur).
async function imdbKimlikleri(apiKey, ogeler) {
  const sonuc = new Map()
  const anahtarlar = [...new Set(ogeler.map((o) => `${o.tur === 'dizi' ? 'dizi' : 'sinema'}_${o.tmdbId}`))]
  const mevcut = []
  for (let i = 0; i < anahtarlar.length; i += 300) {
    const parca = anahtarlar.slice(i, i + 300).map((a) => db.collection('tmdbImdbEslesme').doc(a))
    mevcut.push(...(await db.getAll(...parca)))
  }
  const eksik = []
  mevcut.forEach((s, i) => (s.exists ? sonuc.set(anahtarlar[i], s.data().imdb || null) : eksik.push(anahtarlar[i])))
  let sira = 0
  async function isci() {
    while (sira < eksik.length) {
      const a = eksik[sira++]
      const [tur, id] = a.split('_')
      try {
        const r = await fetch(`https://api.themoviedb.org/3/${tur === 'dizi' ? 'tv' : 'movie'}/${id}/external_ids?api_key=${apiKey}`)
        if (!r.ok) continue
        const imdb = (await r.json()).imdb_id || null
        sonuc.set(a, imdb)
        await db.collection('tmdbImdbEslesme').doc(a).set({ imdb, tarih: FieldValue.serverTimestamp() })
      } catch {
        /* geçici hata: bir sonraki kurulumda tekrar denenir */
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, isci))
  return sonuc
}

// --- Raf kimliğinden kaynağı çöz (manifesti kurmadan) ---
function kaynakCoz(id) {
  let m
  if ((m = id.match(/^sd-dijital-(film|dizi)$/))) return { tip: 'dijital', tur: m[1] === 'dizi' ? 'dizi' : 'sinema', ortak: true, sure: 180 * DK }
  if ((m = id.match(/^sd-platform-([\w-]+)-(film|dizi)$/))) return { tip: 'platform', platformId: m[1], tur: m[2] === 'dizi' ? 'dizi' : 'sinema', ortak: true, sure: 180 * DK }
  if ((m = id.match(/^sd-dis-([\w-]+)$/))) return { tip: 'dis', listeId: m[1], ortak: true, sure: 360 * DK }
  if ((m = id.match(/^sd-oscar-([\w-]+)$/))) return { tip: 'oscar', sezonId: m[1], ortak: true, sure: 360 * DK }
  if ((m = id.match(/^sd-izleyeceklerim-(film|dizi)$/))) return { tip: 'izlenecek', tur: m[1] === 'dizi' ? 'dizi' : 'sinema', ortak: false, sure: 15 * DK }
  if ((m = id.match(/^sd-liste-([\w-]+)-(film|dizi)$/))) return { tip: 'liste', listeId: m[1], tur: m[2] === 'dizi' ? 'dizi' : 'sinema', ortak: false, sure: 15 * DK }
  return null
}

// Bir rafın sıralı öğeleri: [{ tur, tmdbId, ad, yil, poster }]
async function stremioOgeleri(uid, k) {
  if (k.tip === 'izlenecek') {
    const s = await db.collection('izlenecekler').where('kullaniciId', '==', uid).where('tur', '==', k.tur).get()
    return s.docs
      .map((d) => d.data())
      .filter((o) => o.durum !== 'tamamlandi')
      .sort((a, b) => (b.eklemeTarihi?.toMillis?.() || 0) - (a.eklemeTarihi?.toMillis?.() || 0))
      .map((o) => ({ tur: o.tur, tmdbId: o.disId, ad: o.baslik, yil: o.alt, poster: o.posterUrl }))
  }
  if (k.tip === 'liste') {
    const l = await db.collection('kisiselListeler').doc(k.listeId).get()
    if (!l.exists || l.data().kullaniciId !== uid) return []
    const s = await db.collection('kisiselListeOgeleri').where('listeId', '==', k.listeId).get()
    return s.docs
      .map((d) => d.data())
      .filter((o) => o.tur === k.tur)
      .sort((a, b) => (a.sira ?? 0) - (b.sira ?? 0))
      .map((o) => ({ tur: o.tur, tmdbId: o.disId, ad: o.baslik, yil: o.alt, poster: o.posterUrl }))
  }
  if (k.tip === 'dis') {
    const l = await db.collection('disariListeler').doc(k.listeId).get()
    const tur = l.exists && l.data().tur === 'dizi' ? 'dizi' : 'sinema'
    const s = await db.collection('disariListeler').doc(k.listeId).collection('filmler').orderBy('siraNo', 'asc').get()
    return s.docs.map((d) => ({ tur, tmdbId: d.id, ad: d.data().baslik, yil: d.data().yil, poster: d.data().posterUrl }))
  }
  if (k.tip === 'oscar') {
    const s = await db.collection('oscarAdaylari').where('sezonId', '==', k.sezonId).get()
    const sayac = new Map()
    s.docs.forEach((d) => {
      const a = d.data()
      if ((a.tur || 'film') !== 'film' || !a.tmdbId) return
      const key = String(a.tmdbId)
      const v = sayac.get(key) || { tur: 'sinema', tmdbId: key, ad: a.filmBasligi, yil: a.filmYili, poster: a.posterUrl, adaylik: 0 }
      v.adaylik++
      sayac.set(key, v)
    })
    return [...sayac.values()].sort((a, b) => b.adaylik - a.adaylik)
  }
  if (k.tip === 'platform') {
    const sinir = new Date(Date.now() - 30 * 86400e3)
    const s = await db
      .collection('platformYeniEklenenler')
      .where('platformId', '==', k.platformId)
      .where('tur', '==', k.tur)
      .where('tespitTarihi', '>=', sinir)
      .orderBy('tespitTarihi', 'desc')
      .get()
    const gorulen = new Set()
    return s.docs
      .map((d) => d.data())
      .filter((o) => o.disId && !gorulen.has(String(o.disId)) && gorulen.add(String(o.disId)))
      .map((o) => ({ tur: o.tur, tmdbId: o.disId, ad: o.baslik, poster: o.posterUrl }))
  }
  if (k.tip === 'dijital') {
    // v358.15: ana sayfadaki "Dijitale Yeni Çıkanlar" şeridiyle aynı mantık —
    //  • elle eklenenler (yalnızca 💻 Dijital; platform etiketliler platform kataloglarında var)
    //  • + filmlerde TMDB'den otomatik gelen ABD dijital çıkışları (onbellek/dijitalOtomatik, gizlenenler hariç)
    //  • elle/otomatik önceliği YOK: yalnızca tarihe göre (elle: ekleme, otomatik: ABD dijital çıkış tarihi)
    const [s, oto] = await Promise.all([
      db.collection('dijitalYeniCikanlar').where('tur', '==', k.tur).get(),
      k.tur === 'sinema' ? db.collection('onbellek').doc('dijitalOtomatik').get() : Promise.resolve(null),
    ])
    const elle = s.docs
      .map((d) => d.data())
      .filter((o) => !o.platformEtiketi || o.platformEtiketi === '💻 Dijital')
      .map((o) => ({ tur: o.tur, tmdbId: o.disId, ad: o.baslik, yil: o.alt, poster: o.posterUrl, zaman: o.tarih?.toMillis?.() || 0 }))
    const otomatik = (oto?.exists ? oto.data().ogeler || [] : [])
      .filter((o) => !o.gizli)
      .map((o) => ({ tur: 'sinema', tmdbId: o.disId, ad: o.baslik, poster: o.posterUrl, zaman: Date.parse(`${o.dijitalTarih}T12:00:00Z`) || o.eklenme || 0 }))
    const gorulen = new Set()
    return [...elle, ...otomatik]
      .sort((a, b) => b.zaman - a.zaman)
      .filter((o) => o.tmdbId && !gorulen.has(String(o.tmdbId)) && gorulen.add(String(o.tmdbId)))
      .map(({ zaman, ...o }) => o) // eslint-disable-line no-unused-vars
  }
  return []
}

// Rafın tamamı (en çok 500 öğe), IMDb kimlikleriyle hazır "metas" listesi.
async function rafMetalari(uid, id, tip) {
  const k = kaynakCoz(id)
  if (!k) return []
  const anahtar = k.ortak ? `ortak_raf_${id}` : `kisi_${uid}_raf_${id}`
  return onbellekli(anahtar, k.sure, async () => {
    const ogeler = (await stremioOgeleri(uid, k)).slice(0, 500)
    const imdb = await imdbKimlikleri(TMDB_API_KEY.value(), ogeler)
    return ogeler
      .map((o) => {
        const tt = imdb.get(`${o.tur === 'dizi' ? 'dizi' : 'sinema'}_${o.tmdbId}`)
        if (!tt) return null
        const m = { id: tt, type: tip, name: o.ad || '', posterShape: 'poster' }
        if (o.poster) m.poster = o.poster
        if (o.yil) m.releaseInfo = String(o.yil).slice(0, 4)
        return m
      })
      .filter(Boolean)
  })
}

// Ortak raflar (herkes için aynı): 3 saatte bir kurulur.
function ortakKataloglar() {
  return onbellekli('ortak_katalog_listesi', 180 * DK, async () => {
    const kataloglar = [{ id: 'sd-dijital-film', type: 'movie', name: 'Dijitalde Yeni Çıkanlar' }]
    const [dijitalDizi, platformYeni, dislar, sezonlar] = await Promise.all([
      db.collection('dijitalYeniCikanlar').where('tur', '==', 'dizi').limit(1).get(),
      db.collection('platformYeniEklenenler').where('tespitTarihi', '>=', new Date(Date.now() - 30 * 86400e3)).select('platformId', 'platformAdi', 'tur').get(),
      db.collection('disariListeler').orderBy('sira', 'asc').get(),
      db.collection('oscarSezonlari').get(),
    ])
    if (!dijitalDizi.empty) kataloglar.push({ id: 'sd-dijital-dizi', type: 'series', name: 'Dijitalde Yeni Çıkanlar' })
    const sayac = new Map()
    platformYeni.docs.forEach((d) => {
      const v = d.data()
      const tip = stremioTipi(v.tur)
      if (!tip || !v.platformId) return
      const k = `${v.platformId}|${v.tur}`
      const o = sayac.get(k) || { id: `sd-platform-${v.platformId}-${v.tur === 'dizi' ? 'dizi' : 'film'}`, type: tip, name: `${v.platformAdi || 'Platform'} · Yeni`, sayi: 0 }
      o.sayi++
      sayac.set(k, o)
    })
    ;[...sayac.values()].sort((a, b) => b.sayi - a.sayi).forEach(({ id, type, name }) => kataloglar.push({ id, type, name }))
    dislar.docs.forEach((d) => kataloglar.push({ id: `sd-dis-${d.id}`, type: stremioTipi(d.data().tur === 'dizi' ? 'dizi' : 'sinema'), name: d.data().ad || d.data().kisaAd || 'Liste' }))
    const oscar = sezonlar.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((s) => (s.torenTuru || 'oscar') === 'oscar')
      .sort((a, b) => String(b.torenTarihi || '').localeCompare(String(a.torenTarihi || '')))[0]
    if (oscar) kataloglar.push({ id: `sd-oscar-${oscar.id}`, type: 'movie', name: `${oscar.ad || 'Oscar'} · Adaylar` })
    return kataloglar
  })
}

// Kişisel raflar: İzleyeceklerim + Listelerim (30 dakikada bir kurulur).
function kisiselKataloglar(uid, listeDahil = true) {
  return onbellekli(`kisi_${uid}_katalog_listesi${listeDahil ? '' : '_listesiz'}`, 30 * DK, async () => {
    const kataloglar = [
      { id: 'sd-izleyeceklerim-film', type: 'movie', name: 'İzleyeceklerim' },
      { id: 'sd-izleyeceklerim-dizi', type: 'series', name: 'İzleyeceklerim' },
    ]
    if (!listeDahil) return kataloglar
    const listeler = await db.collection('kisiselListeler').where('kullaniciId', '==', uid).get()
    for (const l of listeler.docs) {
      const ogeler = await db.collection('kisiselListeOgeleri').where('listeId', '==', l.id).select('tur').get()
      const turler = new Set(ogeler.docs.map((d) => d.data().tur))
      const ad = l.data().baslik || 'Liste'
      if (turler.has('sinema')) kataloglar.push({ id: `sd-liste-${l.id}-film`, type: 'movie', name: ad })
      if (turler.has('dizi')) kataloglar.push({ id: `sd-liste-${l.id}-dizi`, type: 'series', name: ad })
    }
    return kataloglar
  })
}

// Kişisel anahtar → { uid, raflar } (2 dk bellekte; iptal ya da raf seçimi en geç 2 dk sonra yansır).
const TUM_RAFLAR = ['dijital', 'platform', 'izlenecek', 'liste', 'dis', 'oscar']
async function anahtardanKullanici(anahtar) {
  return onbellekliBellek(`anahtar_${anahtar}`, 2 * DK, async () => {
    const s = await db.collection('stremioAnahtarlari').doc(anahtar).get()
    if (!s.exists) return null
    // Eklenti şimdilik yalnızca site yöneticilerine açık: yönetici olmayanın adresi çalışmaz.
    const k = await db.collection('kullanicilar').doc(s.data().kullaniciId).get()
    if (!k.exists || k.data().yonetici !== true) return null
    const r = s.data().raflar
    return { uid: s.data().kullaniciId, raflar: Array.isArray(r) ? r : TUM_RAFLAR }
  })
}
// Raf kimliği → grup (üyenin raf seçimiyle eşleşir)
function rafGrubu(id) {
  if (id.startsWith('sd-dijital-')) return 'dijital'
  if (id.startsWith('sd-platform-')) return 'platform'
  if (id.startsWith('sd-izleyeceklerim-')) return 'izlenecek'
  if (id.startsWith('sd-liste-')) return 'liste'
  if (id.startsWith('sd-dis-')) return 'dis'
  if (id.startsWith('sd-oscar-')) return 'oscar'
  return null
}
async function onbellekliBellek(anahtar, sureMs, uret) {
  const b = bellek.get(anahtar)
  if (b && b.bitis > Date.now()) return b.veri
  const veri = await uret()
  bellek.set(anahtar, { veri, bitis: Date.now() + sureMs })
  return veri
}

exports.stremio = onRequest(
  { secrets: [TMDB_API_KEY], timeoutSeconds: 120, memory: '512MiB', cors: true, maxInstances: 3, concurrency: 40 },
  async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*')
    res.set('Access-Control-Allow-Headers', '*')
    if (req.method === 'OPTIONS') return res.status(204).send('')
    const parcalar = req.path.replace(/^\/+/, '').replace(/^stremio\//, '').split('/').map(decodeURIComponent)
    const anahtar = parcalar[0] || ''
    if (!/^[A-Za-z0-9]{20,64}$/.test(anahtar)) return res.status(404).json({ err: 'Geçersiz adres' })
    try {
      const sahip = await anahtardanKullanici(anahtar)
      if (!sahip) return res.status(404).json({ err: 'Bu adres iptal edilmiş ya da hiç oluşturulmamış.' })
      const { uid, raflar } = sahip
      const secili = (k) => raflar.includes(rafGrubu(k.id))

      if (parcalar[1] === 'manifest.json') {
        // Seçilmeyen gruplar hiç kurulmaz (ör. Listelerim kapalıysa listeler okunmaz).
        const [ortak, kisisel] = await Promise.all([
          ['dijital', 'platform', 'dis', 'oscar'].some((g) => raflar.includes(g)) ? ortakKataloglar() : [],
          raflar.includes('izlenecek') || raflar.includes('liste') ? kisiselKataloglar(uid, raflar.includes('liste')) : [],
        ])
        // Sıra: Dijitalde Yeni + platform rafları, sonra kişisel raflar, sonra dış listeler ve Oscar.
        const ust = ortak.filter((k) => k.id.startsWith('sd-dijital-') || k.id.startsWith('sd-platform-'))
        const alt = ortak.filter((k) => !ust.includes(k))
        // Manifest ucuz (önbellekten); raf seçimi değişince çabuk yansısın diye kısa tutulur.
        res.set('Cache-Control', 'public, max-age=3600')
        res.set('CDN-Cache-Control', 'public, max-age=300')
        return res.json({
          id: 'net.seyirdefteri.katalog',
          version: '2.0.0',
          name: 'Seyirdefteri',
          description: 'Seyirdefteri: Dijitalde Yeni Çıkanlar, platformlarda yeni, izleyeceklerin, listelerin ve Oscar adayları — yalnızca katalog.',
          logo: 'https://seyirdefteri.net/icons/icon-512.png',
          resources: ['catalog'],
          types: ['movie', 'series'],
          idPrefixes: ['tt'],
          catalogs: [...ust, ...kisisel, ...alt].filter(secili).map((k) => ({ id: k.id, type: k.type, name: k.name, extra: [{ name: 'skip', isRequired: false }] })),
          behaviorHints: { configurable: false },
        })
      }

      if (parcalar[1] === 'catalog') {
        const tip = parcalar[2]
        const id = (parcalar[3] || '').replace(/\.json$/, '')
        const skip = Number(((parcalar[4] || '').match(/skip=(\d+)/) || [])[1] || 0)
        if (!['movie', 'series'].includes(tip) || !kaynakCoz(id) || !raflar.includes(rafGrubu(id))) return res.json({ metas: [] })
        const metas = await rafMetalari(uid, id, tip)
        const kisisel = !kaynakCoz(id).ortak
        res.set('Cache-Control', `public, max-age=${kisisel ? 900 : 3600}`)
        res.set('CDN-Cache-Control', `public, max-age=${kisisel ? 600 : 3600}`)
        return res.json({ metas: metas.slice(skip, skip + STREMIO_SAYFA) })
      }
      return res.status(404).json({ err: 'Bilinmeyen istek' })
    } catch (e) {
      console.error('stremio hata', e)
      return res.status(500).json({ err: 'Katalog hazırlanamadı' })
    }
  }
)

// ==================== 📰 OTOMATİK HABER AKIŞI (v332) ====================
// Ayrıntı: haberAkisi.js — RSS → hassas konu eleme → Gemini özet → TMDB eşleme → onay bekleyen haber.
Object.assign(exports, require('./haberAkisi.js')({ db, FieldValue, TMDB_API_KEY }))

// ==================== 👥 KULÜP ÜYELERİ BİRBİRİNİ TAKİP ETSİN (v342) ====================
// Bir topluluğa yeni üye katılınca (topluluklar/{id}/uyeler/{uid} oluşunca) o üye ile mevcut
// tüm üyeler karşılıklı takipleşir. Var olan takipler ellenmez (tarihleri korunur), bildirim
// gönderilmez. Üyelikten ayrılınca takip kaldırılmaz (kişisel tercih sayılır).
async function karsilikliTakipEt(uid, digerleri) {
  if (!digerleri.length) return 0
  const [takipEttiklerim, takipcilerim] = await Promise.all([
    db.collection('kullanicilar').doc(uid).collection('takipEdilenler').get(),
    db.collection('kullanicilar').doc(uid).collection('takipciler').get(),
  ])
  const edilen = new Set(takipEttiklerim.docs.map((d) => d.id))
  const eden = new Set(takipcilerim.docs.map((d) => d.id))
  const yazmalar = []
  const zaman = FieldValue.serverTimestamp()
  for (const h of digerleri) {
    if (h === uid) continue
    if (!edilen.has(h)) {
      yazmalar.push([db.collection('kullanicilar').doc(uid).collection('takipEdilenler').doc(h), { tarih: zaman, otomatik: true }])
      yazmalar.push([db.collection('kullanicilar').doc(h).collection('takipciler').doc(uid), { tarih: zaman, otomatik: true }])
    }
    if (!eden.has(h)) {
      yazmalar.push([db.collection('kullanicilar').doc(h).collection('takipEdilenler').doc(uid), { tarih: zaman, otomatik: true }])
      yazmalar.push([db.collection('kullanicilar').doc(uid).collection('takipciler').doc(h), { tarih: zaman, otomatik: true }])
    }
  }
  for (let i = 0; i < yazmalar.length; i += 400) {
    const b = db.batch()
    yazmalar.slice(i, i + 400).forEach(([ref, veri]) => b.set(ref, veri, { merge: true }))
    await b.commit()
  }
  return yazmalar.length / 2
}

exports.kulupUyesiTakiplesme = onDocumentCreated('topluluklar/{toplulukId}/uyeler/{uid}', async (event) => {
  const { toplulukId, uid } = event.params
  const uyeler = await db.collection('topluluklar').doc(toplulukId).collection('uyeler').get()
  const n = await karsilikliTakipEt(uid, uyeler.docs.map((d) => d.id))
  console.log(`kulupUyesiTakiplesme: ${toplulukId}/${uid} → ${n} yeni takip`)
})

// Mevcut üyeler için bir kerelik eşitleme (yönetici, topluluk sayfasındaki düğmeden çağırır).
exports.kulupTakipleriniEsitle = onCall(async (request) => {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
  const ben = await db.collection('kullanicilar').doc(uid).get()
  if (ben.data()?.yonetici !== true) throw new HttpsError('permission-denied', 'Yalnızca yönetici')
  const topluluklar = await db.collection('topluluklar').get()
  let toplam = 0
  for (const t of topluluklar.docs) {
    const uyeler = (await t.ref.collection('uyeler').get()).docs.map((d) => d.id)
    for (const u of uyeler) toplam += await karsilikliTakipEt(u, uyeler)
  }
  return { yeniTakip: toplam }
})


// ==================== 🔔 KULÜP ARKADAŞI ETKİNLİKLERİ (v343) ====================
// Kulüp arkadaşın bir yapımı puanlayınca, yorum yazınca ya da kulüp etkinliğine eleştiri
// girince aynı kulüpteki üyelere bildirim gider (bildirim merkezi + push).
// Toplu içe aktarma (Letterboxd vb.) bildirim yağmuru yapmasın diye kişi başına saatte en çok
// 3 puan bildirimi gönderilir (sistem/bildirimSiniri_{uid} belgesinde tutulur).

// Kişinin üye olduğu tüm toplulukların diğer üyeleri (tekil)
async function kulupArkadaslariUidleri(uid) {
  const topluluklar = await db.collection('topluluklar').get()
  const kume = new Set()
  await Promise.all(
    topluluklar.docs.map(async (t) => {
      const ben = await t.ref.collection('uyeler').doc(uid).get()
      if (!ben.exists) return
      const uyeler = await t.ref.collection('uyeler').get()
      uyeler.docs.forEach((d) => d.id !== uid && kume.add(d.id))
    })
  )
  return [...kume]
}

async function kullaniciAdi(uid) {
  const k = await db.collection('kullanicilar').doc(uid).get()
  const v = k.data() || {}
  return v.gorunumTercihi === 'kullaniciAdi' && v.kullaniciAdi ? v.kullaniciAdi : v.adSoyad || v.kullaniciAdi || 'Kulüp arkadaşın'
}

// Saatlik sınır: true dönerse bildirim gönderilebilir
async function puanBildirimHakkiVarMi(uid, enCok = 3) {
  const ref = db.collection('sistem').doc(`bildirimSiniri_${uid}`)
  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref)
    const simdi = Date.now()
    const son = (s.exists ? s.data().zamanlar || [] : []).filter((t) => simdi - t < 3600 * 1000)
    if (son.length >= enCok) return false
    tx.set(ref, { zamanlar: [...son, simdi] })
    return true
  })
}

const eserUrl = (tur, disId) => (tur === 'kitap' ? `/kitap/${disId}` : tur === 'dizi' ? `/dizi/${disId}` : `/film/${disId}`)
const yildizMetni = (p) => (p == null ? '' : `${Number(p).toLocaleString('tr-TR')} ★`)

exports.kulupArkadasiPuanBildirimi = onDocumentWritten('eserPuanlari/{puanId}', async (event) => {
  const once = event.data.before.exists ? event.data.before.data() : null
  const sonra = event.data.after.exists ? event.data.after.data() : null
  // Yalnızca İLK kez puan verildiğinde (puan yokken var olunca); düzeltmeler ve silmeler bildirim üretmez.
  if (!sonra || sonra.puan == null || once?.puan != null) return
  const uid = sonra.kullaniciId
  if (!uid) return
  const alicilar = await kulupArkadaslariUidleri(uid)
  if (!alicilar.length) return
  if (!(await puanBildirimHakkiVarMi(uid))) return
  const ad = await kullaniciAdi(uid)
  await bildirimleriYazVeGonder(alicilar, {
    tur: 'kulup_puan',
    baslik: `⭐ ${ad} puanladı`,
    govde: `${sonra.baslik || 'Bir yapım'}${sonra.yil ? ` (${sonra.yil})` : ''} — ${yildizMetni(sonra.puan)}`,
    url: eserUrl(sonra.tur, sonra.disId),
  })
})

exports.kulupArkadasiYorumBildirimi = onDocumentCreated('yorumlar/{yorumId}', async (event) => {
  const v = event.data.data()
  if (!v?.yazarId) return
  const alicilar = await kulupArkadaslariUidleri(v.yazarId)
  if (!alicilar.length) return
  const kisa = String(v.metin || '').replace(/\s+/g, ' ').slice(0, 110)
  await bildirimleriYazVeGonder(alicilar, {
    tur: 'kulup_yorum',
    baslik: `💬 ${v.yazarAdi || 'Kulüp arkadaşın'} · ${v.eserBaslik || 'yorum'}`,
    govde: kisa + (String(v.metin || '').length > 110 ? '…' : ''),
    url: eserUrl(v.eserTur, v.eserDisId),
  })
})

// Kulüp Eleştirmenleri: etkinlik filmine puan + tek cümle girildiğinde o kulübün üyelerine
exports.kulupElestiriBildirimi = onDocumentWritten('gelecekEtkinlikler/{etkinlikId}/elestiriler/{uid}', async (event) => {
  const once = event.data.before.exists ? event.data.before.data() : null
  const sonra = event.data.after.exists ? event.data.after.data() : null
  if (!sonra || once) return // yalnızca ilk giriş
  const e = (await db.collection('gelecekEtkinlikler').doc(event.params.etkinlikId).get()).data()
  if (!e?.topluluklId) return
  const alicilar = await topluluklarUyeUidleriGetir(e.topluluklId, event.params.uid)
  const puan10 = sonra.puan != null ? Number(sonra.puan) * 2 : null
  await bildirimleriYazVeGonder(alicilar, {
    tur: 'kulup_elestiri',
    baslik: `🎞️ ${sonra.kullaniciAdi || 'Kulüp arkadaşın'} · ${e.eserBaslik || e.baslik}`,
    govde: `${puan10 != null ? `${puan10.toLocaleString('tr-TR')}/10 — ` : ''}${sonra.cumle || ''}`.slice(0, 160),
    url: eserUrl(e.eserTur || 'sinema', e.eserTmdbId),
  })
})


// ==================== ⏰ BİRLEŞİK ZAMANLANMIŞ GÖREVLER (v347) ====================
// Cloud Scheduler hesap başına 3 göreve kadar ücretsiz, sonrası görev başına aylık ~0,10 $.
// 9 ayrı zamanlanmış fonksiyon vardı → 3'e indirildi (sabah işleri, 09:00 hatırlatmaları,
// haber akışı). Görevler sırayla çalışır; biri hata verirse diğerleri yine çalışır.
async function sirayla(etiket, gorevler) {
  for (const [ad, fn] of gorevler) {
    try {
      await fn()
    } catch (e) {
      console.error(`${etiket} › ${ad} hata:`, e)
    }
  }
}

// ==================== 💻 DİJİTALDE YENİ — OTOMATİK (v355) ====================
// Ayrıntı: dijitalOtomatik.js — TMDB ABD dijital (VOD) çıkışları → onbellek/dijitalOtomatik (tek belge).
const dijitalOtomatikModulu = require('./dijitalOtomatik.js')({ db, FieldValue, TMDB_API_KEY, onCall, HttpsError })
exports.dijitalOtomatikYonet = dijitalOtomatikModulu.dijitalOtomatikYonet

// 📚 Bookinton "Yeni Çıkanlar" adayları (v358.3) — ayrıntı: bookinton.js
const bookintonModulu = require('./bookinton.js')({ db, FieldValue, onCall, HttpsError })
exports.bookintonYeniCikanlar = bookintonModulu.bookintonYeniCikanlar
exports.bookintonListeler = bookintonModulu.bookintonListeler // Çok Satanlar + Öneri Listeleri (v358.4)

// 06:00 — platformlarda yeni eklenenler, yakında gelenlerin geçişi; ayın 1'inde rastgele öneri havuzu
exports.sabahGorevleri = onSchedule(
  { schedule: '0 6 * * *', timeZone: 'Europe/Istanbul', secrets: [TMDB_API_KEY], timeoutSeconds: 540, memory: '512MiB' },
  async () => {
    const gorevler = [
      ['platformYeniEklenenler', platformYeniEklenenleriTespitEtGorevi],
      ['yakindaGelenlerGecis', yakindaGelenleriGecisYapGorevi],
      // Platform tespitinden SONRA: platforma düşen filmler dijital listesinden ayıklanabilsin
      ['dijitalOtomatik', dijitalOtomatikModulu.dijitalOtomatikCek],
    ]
    const bugunAyinBiri = new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric' }) === '1'
    if (bugunAyinBiri) gorevler.push(['rastgeleOneriHavuzu', rastgeleOneriHavuzunuGuncelleGorevi])
    // Pazar: izleme özetlerinin tam yeniden kurulumu (tetikleyicilerin kaçırdığı olursa düzelir)
    const pazarMi = new Date().toLocaleDateString('en-US', { timeZone: 'Europe/Istanbul', weekday: 'short' }) === 'Sun'
    if (pazarMi) gorevler.push(['izlemeOzetleri', () => require('./izlemeOzeti.js')({ db, FieldValue, ekKurulum: () => require('./ozetler.js')({ db, FieldValue }).ozetleriKur() }).izlemeOzetleriniYenidenKur()])
    await sirayla('sabahGorevleri', gorevler)
  }
)

// 09:00 — günlük hatırlatmalar
exports.gunlukHatirlatmalar = onSchedule(
  { schedule: '0 9 * * *', timeZone: 'Europe/Istanbul', secrets: [TMDB_API_KEY], timeoutSeconds: 540 },
  async () => {
    await sirayla('gunlukHatirlatmalar', [
      ['etkinlik', etkinlikHatirlatmasiGorevi],
      ['geziUcusCheckIn', geziUcusCheckInHatirlatmasiGorevi],
      ['kitapIade', kitapIadeHatirlatmasiGorevi],
      ['odulTahmin', odulTahminHatirlatmasiGorevi],
      ['diziBolum', diziBolumHatirlatmasiGorevi],
    ])
  }
)

// ==================== 🛑 OKUMA FRENİ (v349) ====================
// Ayrıntı: okumaFreni.js — saatlik okuma ölçümü, sistem/fren seviyesi, yöneticiye bildirim.
Object.assign(exports, require('./okumaFreni.js')({ db, FieldValue, bildirimleriYazVeGonder }))

// ==================== 🎞️ İZLEME ÖZETLERİ (v350) ====================
// Ayrıntı: izlemeOzeti.js — üye başına tek özet belgesi; istemci binlerce okuma yerine 1 okuma yapar.
const izlemeOzetiModulu = require('./izlemeOzeti.js')({ db, FieldValue, ekKurulum: () => require('./ozetler.js')({ db, FieldValue }).ozetleriKur() })
exports.izlemeOzetiGunluk = izlemeOzetiModulu.izlemeOzetiGunluk
exports.izlemeOzetiPuan = izlemeOzetiModulu.izlemeOzetiPuan
exports.izlemeOzetiIzlenecek = izlemeOzetiModulu.izlemeOzetiIzlenecek
exports.izlemeOzetleriniKur = izlemeOzetiModulu.izlemeOzetleriniKur

// ==================== 📦 HAZIR ÖZETLER (v351) ====================
// Ayrıntı: ozetler.js — kulüp puan özetleri ve ruh hâli kataloğu (çok belge yerine tek belge).
const ozetlerModulu = require('./ozetler.js')({ db, FieldValue })
exports.kulupOzetiElestiri = ozetlerModulu.kulupOzetiElestiri
exports.kulupOzetiPuan = ozetlerModulu.kulupOzetiPuan
exports.kulupOzetiEtkinlik = ozetlerModulu.kulupOzetiEtkinlik
exports.ruhKatalogu = ozetlerModulu.ruhKatalogu
