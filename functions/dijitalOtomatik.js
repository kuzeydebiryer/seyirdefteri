// ==================== 💻 DİJİTALDE YENİ ÇIKANLAR — OTOMATİK (v355) ====================
// TMDB'de ABD için "type 4 = Dijital" (VOD: kiralama/satın alma) çıkış tarihi son
// 14 gün içinde olan, yeterince oy almış filmleri bulur. Letterboxd'daki "New releases
// on digital VOD" listesinin otomatik karşılığı.
//
// Okuma maliyeti: her şey TEK bir belgede (onbellek/dijitalOtomatik → ogeler dizisi).
// İstemci saatte en fazla 1 okuma yapar. onbellek koleksiyonu istemciye salt okunur,
// yazma yalnızca buradan (admin SDK) — firestore.rules DEĞİŞMEDİ.
//
// Gizlenen öğeler dizide `gizli: true` olarak kalır; böylece ertesi gün tekrar
// eklenmez. 30 gün sonra listeden tamamen düşer (o zamana kadar 14 günlük pencerenin
// dışına çıkmış olur).

const PENCERE_GUN = 14 // dijital çıkışı son kaç gün içinde olanlar
const SAKLAMA_GUN = 30 // listede kaç gün kalsın
const GUNLUK_EN_FAZLA = 10 // bir çalıştırmada en fazla kaç yeni film
const EN_AZ_OY = 20 // TMDB vote_count eşiği (seçicilik)
const TARANACAK_SAYFA = 3 // discover sayfası (20'şer)

module.exports = ({ db, FieldValue, TMDB_API_KEY, onCall, HttpsError }) => {
  const ref = db.collection('onbellek').doc('dijitalOtomatik')

  function isoGun(tarih) {
    return tarih.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }) // YYYY-MM-DD
  }

  async function tmdb(apiKey, yol) {
    const ayrac = yol.includes('?') ? '&' : '?'
    const res = await fetch(`https://api.themoviedb.org/3${yol}${ayrac}api_key=${apiKey}`)
    if (!res.ok) throw new Error(`TMDB ${res.status} ${yol}`)
    return res.json()
  }

  // ABD dijital (type 4) çıkış tarihi — yoksa null
  async function abdDijitalTarihi(apiKey, id) {
    const veri = await tmdb(apiKey, `/movie/${id}/release_dates`)
    const abd = (veri.results || []).find((r) => r.iso_3166_1 === 'US')
    const tarihler = (abd?.release_dates || []).filter((r) => r.type === 4 && r.release_date).map((r) => r.release_date.slice(0, 10))
    return tarihler.sort()[0] || null
  }

  // Verilen disId'lerden, belirtilen koleksiyonda zaten bulunanlar ('in' sorgusu 30'luk parçalar)
  async function koleksiyondaOlanlar(koleksiyon, idler) {
    const bulunan = new Set()
    for (let i = 0; i < idler.length; i += 30) {
      const parca = idler.slice(i, i + 30)
      if (!parca.length) continue
      const snap = await db.collection(koleksiyon).where('disId', 'in', parca).select('disId').get()
      snap.docs.forEach((d) => bulunan.add(Number(d.data().disId)))
    }
    return bulunan
  }

  async function dijitalOtomatikCek() {
    const apiKey = TMDB_API_KEY.value()
    const simdi = Date.now()
    const snap = await ref.get()
    let ogeler = (snap.exists ? snap.data().ogeler || [] : []).filter((o) => simdi - (o.eklenme || 0) < SAKLAMA_GUN * 864e5)

    const bugun = isoGun(new Date())
    const baslangic = isoGun(new Date(simdi - PENCERE_GUN * 864e5))

    const sonuclar = []
    for (let sayfa = 1; sayfa <= TARANACAK_SAYFA; sayfa++) {
      const veri = await tmdb(
        apiKey,
        `/discover/movie?language=tr-TR&region=US&with_release_type=4&release_date.gte=${baslangic}&release_date.lte=${bugun}` +
          `&sort_by=popularity.desc&vote_count.gte=${EN_AZ_OY}&include_adult=false&page=${sayfa}`
      )
      sonuclar.push(...(veri.results || []))
      if (sayfa >= (veri.total_pages || 1)) break
    }

    const mevcut = new Set(ogeler.map((o) => o.disId))
    let adaylar = sonuclar.filter((r) => r.poster_path && !mevcut.has(r.id))

    // Elle eklenmiş ya da bir platforma düşmüş olanlar: hem yeni adaylardan hem
    // mevcut otomatik listeden ayıklanır (platforma geçen, platform bölümünde görünür).
    const kontrolIdleri = [...new Set([...adaylar.map((r) => r.id), ...ogeler.filter((o) => !o.gizli).map((o) => o.disId)])]
    const [elleOlan, platformdaOlan] = await Promise.all([
      koleksiyondaOlanlar('dijitalYeniCikanlar', kontrolIdleri),
      koleksiyondaOlanlar('platformYeniEklenenler', kontrolIdleri),
    ])
    const disarida = (id) => elleOlan.has(id) || platformdaOlan.has(id)
    ogeler = ogeler.filter((o) => o.gizli || !disarida(o.disId))
    adaylar = adaylar.filter((r) => !disarida(r.id))

    let eklenen = 0
    for (const r of adaylar) {
      if (eklenen >= GUNLUK_EN_FAZLA) break
      let dijitalTarih = null
      try {
        dijitalTarih = await abdDijitalTarihi(apiKey, r.id)
      } catch (e) {
        console.error('dijitalOtomatik release_dates:', r.id, e.message)
        continue
      }
      // Gerçekten son 14 gün içinde ABD'de dijitale çıkmış olmalı
      if (!dijitalTarih || dijitalTarih < baslangic || dijitalTarih > bugun) continue
      ogeler.push({
        disId: r.id,
        baslik: r.title || r.original_title || '',
        posterUrl: `https://image.tmdb.org/t/p/w342${r.poster_path}`,
        dijitalTarih,
        eklenme: simdi,
      })
      eklenen++
    }

    ogeler.sort((a, b) => (b.dijitalTarih || '').localeCompare(a.dijitalTarih || ''))
    await ref.set({ ogeler, guncelleme: FieldValue.serverTimestamp() })
    return { eklenen, toplam: ogeler.filter((o) => !o.gizli).length }
  }

  // Yönetici: { islem: 'gizle' | 'goster' | 'cek', disId? }
  const dijitalOtomatikYonet = onCall({ secrets: [TMDB_API_KEY], timeoutSeconds: 120 }, async (request) => {
    const uid = request.auth?.uid
    if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
    const ben = await db.collection('kullanicilar').doc(uid).get()
    if (ben.data()?.yonetici !== true) throw new HttpsError('permission-denied', 'Yalnızca yönetici')

    const { islem, disId } = request.data || {}
    if (islem === 'cek') return dijitalOtomatikCek()
    if (islem === 'gizle' || islem === 'goster') {
      await db.runTransaction(async (tx) => {
        const s = await tx.get(ref)
        const ogeler = (s.exists ? s.data().ogeler || [] : []).map((o) =>
          o.disId === Number(disId) ? { ...o, gizli: islem === 'gizle' } : o
        )
        tx.set(ref, { ogeler }, { merge: true })
      })
      return { tamam: true }
    }
    throw new HttpsError('invalid-argument', 'Bilinmeyen işlem')
  })

  return { dijitalOtomatikCek, dijitalOtomatikYonet }
}
