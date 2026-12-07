// 📦 Hazır özet belgeleri (v351) — çok belge okuyan ekranlar için sunucuda tutulan tek belgeler.
//   kulupPuanOzetleri/{etkinlikId} → { liste: [...kulüp üyelerinin puan/eleştiri/ölçütleri], guncelleme }
//       (Eleştirmenler ızgarası, kulüp puan vitrini, film sayfası paneli: film başına ~10–20 okuma → 1)
//   ruhHaliKatalogu/tum → { yapimlar: { 'sinema_550': { b, p, y, n, r:{hafif:2…}, t:{…}, o:{…}, k:{…}, km:{…} } } }
//       (Ruh hâline göre arama ve "bu ruh hâlinde başka yapımlar": tüm etiketler → 1)
// Tetikleyicilerle güncel tutulur; yönetici "Özetleri şimdi kur" ile ve her Pazar baştan kurulur.
const { onDocumentWritten } = require('firebase-functions/v2/firestore')

function gorunenAd(p, yedek) {
  if (p?.gorunumTercihi === 'kullaniciAdi' && p?.kullaniciAdi) return p.kullaniciAdi
  return p?.adSoyad || yedek || 'İsimsiz'
}

module.exports = function ozetler({ db, FieldValue }) {
  // ---------- Kulüp puan özetleri ----------
  async function kulupPuanOzetiHesapla(etkinlikId) {
    const eRef = db.collection('gelecekEtkinlikler').doc(etkinlikId)
    const e = (await eRef.get()).data()
    const ozetRef = db.collection('kulupPuanOzetleri').doc(etkinlikId)
    if (!e || !e.topluluklId || e.eserTmdbId == null || !e.eserTur) return ozetRef.delete().catch(() => {})
    const [uyeSnap, elSnap] = await Promise.all([
      db.collection('topluluklar').doc(e.topluluklId).collection('uyeler').get(),
      eRef.collection('elestiriler').get(),
    ])
    const uidler = uyeSnap.docs.map((d) => d.id)
    const disId = e.eserTur === 'kitap' ? e.eserTmdbId : Number(e.eserTmdbId)
    const [profiller, puanlar] = await Promise.all([
      Promise.all(uidler.map((u) => db.collection('kullanicilar').doc(u).get())),
      Promise.all(uidler.map((u) => db.collection('eserPuanlari').doc(`${e.eserTur}_${disId}_${u}`).get())),
    ])
    const elestiriler = Object.fromEntries(elSnap.docs.map((d) => [d.data().kullaniciId || d.id, d.data()]))
    const liste = []
    uidler.forEach((uid, i) => {
      const p = profiller[i].exists ? profiller[i].data() : { adSoyad: 'Bilinmeyen' }
      const pu = puanlar[i].exists ? puanlar[i].data() : null
      const el = elestiriler[uid]
      const puan = el?.puan ?? pu?.puan ?? null
      const olcutVar = pu?.olcutler && Object.keys(pu.olcutler).length > 0
      if (puan == null && !el?.cumle && !olcutVar) return
      liste.push({
        kullaniciId: uid,
        kullaniciAdi: gorunenAd(p),
        kullaniciAdiKisa: p.kullaniciAdi || '',
        avatarUrl: p.avatarUrl || '',
        puan,
        cumle: el?.cumle || '',
        elestiriVar: !!el,
        olcutler: pu?.olcutler || null,
        olcutYorum: pu?.olcutSpoiler ? '' : pu?.olcutYorum || '',
      })
    })
    await ozetRef.set({ liste, eserTmdbId: e.eserTmdbId, eserTur: e.eserTur, guncelleme: FieldValue.serverTimestamp() })
  }

  async function filminEtkinlikleriniYenile(tur, disId) {
    const deger = tur === 'kitap' ? disId : Number(disId)
    const s = await db.collection('gelecekEtkinlikler').where('eserTmdbId', '==', deger).get()
    await Promise.all(s.docs.filter((d) => (d.data().eserTur || 'sinema') === tur).map((d) => kulupPuanOzetiHesapla(d.id)))
  }

  // ---------- Ruh hâli kataloğu ----------
  const katalogRef = db.collection('ruhHaliKatalogu').doc('tum')
  function ruhOzeti(belgeler) {
    const say = (alan, cok) => {
      const m = {}
      belgeler.forEach((b) => (cok ? b[alan] || [] : b[alan] ? [b[alan]] : []).forEach((k) => (m[k] = (m[k] || 0) + 1)))
      return m
    }
    const b0 = belgeler[0]
    return { b: b0.baslik || '', p: b0.posterUrl || '', y: b0.yil || '', n: belgeler.length, r: say('ruhlar', true), t: say('tempo'), o: say('odak'), k: say('yuk'), km: say('kimle', true) }
  }
  async function ruhYapimiYenile(tur, disId) {
    const s = await db.collection('ruhHaliEtiketleri').where('tur', '==', tur).where('disId', '==', Number(disId)).get()
    const anahtar = `${tur}_${Number(disId)}`
    await katalogRef.set({ yapimlar: { [anahtar]: s.empty ? FieldValue.delete() : ruhOzeti(s.docs.map((d) => d.data())) }, guncelleme: FieldValue.serverTimestamp() }, { merge: true })
  }

  // ---------- Toplu kurulum ----------
  async function hepsiniKur() {
    const etkinlikler = await db.collection('gelecekEtkinlikler').get()
    let etkinlik = 0
    for (const d of etkinlikler.docs) {
      if (d.data().eserTmdbId == null) continue
      await kulupPuanOzetiHesapla(d.id).catch((e) => console.warn('kulupPuanOzeti', d.id, e.message))
      etkinlik++
    }
    const etiketler = await db.collection('ruhHaliEtiketleri').get()
    const gruplar = {}
    etiketler.docs.forEach((d) => {
      const v = d.data()
      ;(gruplar[`${v.tur}_${Number(v.disId)}`] ||= []).push(v)
    })
    await katalogRef.set({ yapimlar: Object.fromEntries(Object.entries(gruplar).map(([k, g]) => [k, ruhOzeti(g)])), guncelleme: FieldValue.serverTimestamp() })
    return { etkinlik, ruhYapim: Object.keys(gruplar).length }
  }

  return {
    ozetleriKur: hepsiniKur,

    kulupOzetiElestiri: onDocumentWritten('gelecekEtkinlikler/{etkinlikId}/elestiriler/{uid}', (e) => kulupPuanOzetiHesapla(e.params.etkinlikId)),

    kulupOzetiPuan: onDocumentWritten('eserPuanlari/{id}', async (e) => {
      const v = (e.data.after.exists ? e.data.after.data() : null) || (e.data.before.exists ? e.data.before.data() : null)
      if (!v?.tur || v.disId == null) return
      // Yalnızca puanla ilgili alanlar değiştiyse (ya da belge eklendi/silindi)
      const once = e.data.before.exists ? e.data.before.data() : {}
      const sonra = e.data.after.exists ? e.data.after.data() : {}
      const ilgili = ['puan', 'olcutler', 'olcutYorum', 'olcutSpoiler'].some((k) => JSON.stringify(once[k] ?? null) !== JSON.stringify(sonra[k] ?? null))
      if (!ilgili) return
      await filminEtkinlikleriniYenile(v.tur, v.disId)
    }),

    kulupOzetiEtkinlik: onDocumentWritten('gelecekEtkinlikler/{etkinlikId}', async (e) => {
      const once = e.data.before.exists ? e.data.before.data() : null
      const sonra = e.data.after.exists ? e.data.after.data() : null
      if (!sonra) return db.collection('kulupPuanOzetleri').doc(e.params.etkinlikId).delete().catch(() => {})
      // Yalnızca film/kulüp değiştiyse yeniden hesapla (katılım, tarih vb. değişikliklerinde değil)
      if (once && once.eserTmdbId === sonra.eserTmdbId && once.topluluklId === sonra.topluluklId && once.eserTur === sonra.eserTur) return
      await kulupPuanOzetiHesapla(e.params.etkinlikId)
    }),

    ruhKatalogu: onDocumentWritten('ruhHaliEtiketleri/{id}', async (e) => {
      const v = (e.data.after.exists ? e.data.after.data() : null) || (e.data.before.exists ? e.data.before.data() : null)
      if (v?.tur && v.disId != null) await ruhYapimiYenile(v.tur, v.disId)
    }),
  }
}
