// 🛑 Okuma Freni (v349)
// Saatte bir Cloud Monitoring'den bugünün (İstanbul günü) Firestore okuma sayısını alır ve
// sistem/fren belgesine seviye yazar. İstemci bu belgeyi okuyup seviyeye göre davranır:
//   seviye 0 — normal
//   seviye 1 (sarı, varsayılan > 60.000/gün) — önbellek süreleri 4 katına çıkar; yöneticiye bildirim
//   seviye 2 (kırmızı, varsayılan > 150.000/gün) — önbellek 12 katı + ağır/isteğe bağlı bölümler
//            (ana sayfadaki bazı vitrinler, kulüp karşılaştırmaları) geçici olarak gizlenir
// Gece yarısı sayaç sıfırlanınca fren kendiliğinden kalkar. Yönetici /okuma-freni sayfasından
// eşikleri değiştirebilir ya da freni elle açıp kapatabilir (elle: 'otomatik' alanı false olur).
// Maliyet: saatte 1 Monitoring API çağrısı (ücretsiz kotada) + 1 Firestore okuma/yazma.
const { onSchedule } = require('firebase-functions/v2/scheduler')

const VARSAYILAN_ESIKLER = { sari: 60000, kirmizi: 150000 }

async function erisimJetonu() {
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
    headers: { 'Metadata-Flavor': 'Google' },
  })
  if (!r.ok) throw new Error(`metadata ${r.status}`)
  return (await r.json()).access_token
}

// İstanbul gününün başlangıcı (UTC+3, yaz saati yok)
function istanbulGunBasi(simdi = new Date()) {
  const ist = new Date(simdi.getTime() + 3 * 3600 * 1000)
  const bas = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 3 * 3600 * 1000
  return { bas: new Date(bas), gun: ist.toISOString().slice(0, 10) }
}

async function bugunkuOkumalar(projeId) {
  const jeton = await erisimJetonu()
  const { bas, gun } = istanbulGunBasi()
  const bitis = new Date()
  const p = new URLSearchParams({
    filter: 'metric.type="firestore.googleapis.com/document/read_count"',
    'interval.startTime': bas.toISOString(),
    'interval.endTime': bitis.toISOString(),
    'aggregation.alignmentPeriod': `${Math.max(60, Math.ceil((bitis - bas) / 1000))}s`,
    'aggregation.perSeriesAligner': 'ALIGN_SUM',
    'aggregation.crossSeriesReducer': 'REDUCE_SUM',
  })
  const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${projeId}/timeSeries?${p}`, { headers: { Authorization: `Bearer ${jeton}` } })
  if (!r.ok) throw new Error(`monitoring ${r.status}: ${(await r.text()).slice(0, 200)}`)
  const j = await r.json()
  let toplam = 0
  ;(j.timeSeries || []).forEach((t) => (t.points || []).forEach((pt) => (toplam += Number(pt.value?.int64Value || pt.value?.doubleValue || 0))))
  return { toplam, gun }
}

module.exports = function okumaFreni({ db, FieldValue, bildirimleriYazVeGonder }) {
  const ref = db.collection('sistem').doc('fren')

  return {
    okumaFreni: onSchedule({ schedule: '5 * * * *', timeZone: 'Europe/Istanbul', timeoutSeconds: 60 }, async () => {
      const projeId = process.env.GCLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId
      const { toplam, gun } = await bugunkuOkumalar(projeId)
      const s = await ref.get()
      const v = s.exists ? s.data() : {}
      const esik = { ...VARSAYILAN_ESIKLER, ...(v.esikler || {}) }
      const otomatikSeviye = toplam > esik.kirmizi ? 2 : toplam > esik.sari ? 1 : 0
      const yeniGun = v.gun !== gun
      // Elle ayar yalnızca aynı gün geçerli; yeni günde otomatiğe döner.
      const elle = !yeniGun && v.otomatik === false
      const seviye = elle ? v.seviye : otomatikSeviye
      const gecmis = { ...(v.gecmis || {}), [gun]: toplam }
      const anahtarlar = Object.keys(gecmis).sort().slice(-21)
      await ref.set(
        {
          seviye,
          otomatik: !elle,
          okuma: toplam,
          gun,
          esikler: esik,
          gecmis: Object.fromEntries(anahtarlar.map((k) => [k, gecmis[k]])),
          guncelleme: FieldValue.serverTimestamp(),
          sonBildirilenSeviye: yeniGun ? 0 : v.sonBildirilenSeviye || 0,
        },
        { merge: true }
      )
      // Seviye yükselince yöneticilere bir kez bildirim
      const onceki = yeniGun ? 0 : v.sonBildirilenSeviye || 0
      if (seviye > onceki) {
        const yoneticiler = await db.collection('kullanicilar').where('yonetici', '==', true).get()
        await bildirimleriYazVeGonder(
          yoneticiler.docs.map((d) => d.id),
          {
            tur: 'okuma_freni',
            baslik: seviye === 2 ? '🛑 Okuma freni: KIRMIZI' : '⚠️ Okuma freni: SARI',
            govde: `Bugün ${toplam.toLocaleString('tr-TR')} Firestore okuması (eşik ${(seviye === 2 ? esik.kirmizi : esik.sari).toLocaleString('tr-TR')}). Site ${seviye === 2 ? 'tasarruf moduna geçti' : 'önbelleği uzattı'}.`,
            url: '/okuma-freni',
          }
        )
        await ref.set({ sonBildirilenSeviye: seviye }, { merge: true })
      }
      console.log(`okumaFreni: ${gun} ${toplam} okuma → seviye ${seviye}${elle ? ' (elle)' : ''}`)
    }),
  }
}
