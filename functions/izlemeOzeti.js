// 🎞️ İzleme özetleri (v350)
// Sorun: Sinematek, Birlikte İzle, Raf Seçkisi, Yönetmen dosyası gibi sayfalar bir üyenin "neleri
// izlediğini" bilmek için üç koleksiyonun TAMAMINI okuyordu (günce + puan + izlenecek). 3.000+ izlemesi
// olan bir üye için bu, sayfa başına ~6.000 okuma demekti.
// Çözüm: her üye için tek bir özet belgesi: izlemeOzetleri/{uid}
//   { sinema: ['550', …], dizi: ['1399', …], plan: { 'sinema_603': [baslik, posterUrl, alt, yil] }, guncelleme }
// Belge tetikleyicilerle anında güncellenir → istemci 6.000 yerine 1 okuma yapar.
// Toplu içe aktarmada (Letterboxd) aynı belgeye çok hızlı yazılabilir; yazma çakışırsa birkaç kez yeniden
// denenir, yine de kaçan olursa haftalık tam yeniden kurulum (Pazar 06:00) ve yönetici düğmesi tamamlar.
const { onDocumentWritten } = require('firebase-functions/v2/firestore')
const { onCall, HttpsError } = require('firebase-functions/v2/https')

module.exports = function izlemeOzeti({ db, FieldValue, ekKurulum }) {
  const ref = (uid) => db.collection('izlemeOzetleri').doc(uid)
  const filmDizi = (v) => v && (v.tur === 'sinema' || v.tur === 'dizi') && v.disId != null
  const bekle = (ms) => new Promise((r) => setTimeout(r, ms))
  // [puan, posterUrl, baslik, alt, yil, tarihMs] — istemci (hooks/useEserPuanlarim.js) aynı biçimi okur/yazar
  const vitrinKaydi = (v) => [v.puan ?? null, v.posterUrl || '', v.baslik || '', v.alt || '', String(v.yil || ''), v.tarih?.toMillis?.() || Date.now()]

  async function yaz(uid, veri, deneme = 0) {
    try {
      await ref(uid).set({ ...veri, guncelleme: FieldValue.serverTimestamp() }, { merge: true })
    } catch (e) {
      if (deneme >= 5) throw e
      await bekle(400 * 2 ** deneme + Math.random() * 600)
      return yaz(uid, veri, deneme + 1)
    }
  }
  async function vitrinYaz(uid, tur, veri, deneme = 0) {
    try {
      await db.collection('profilVitrini').doc(`${uid}_${tur}`).set({ ...veri, guncelleme: FieldValue.serverTimestamp() }, { merge: true })
    } catch (err) {
      if (deneme >= 5) throw err
      await bekle(400 * 2 ** deneme + Math.random() * 600)
      return vitrinYaz(uid, tur, veri, deneme + 1)
    }
  }
  const izlendi = (uid, tur, disId) => yaz(uid, { [tur]: FieldValue.arrayUnion(String(disId)) })

  async function yenidenKur(uid) {
    const [g, p, i] = await Promise.all([
      db.collection('gunlukKayitlari').where('kullaniciId', '==', uid).get(),
      db.collection('eserPuanlari').where('kullaniciId', '==', uid).get(),
      db.collection('izlenecekler').where('kullaniciId', '==', uid).get(),
    ])
    const kume = { sinema: new Set(), dizi: new Set() }
    const plan = {}
    g.docs.forEach((d) => {
      const v = d.data()
      if (filmDizi(v) && v.olayTuru !== 'baslama') kume[v.tur].add(String(v.disId))
    })
    p.docs.forEach((d) => {
      const v = d.data()
      if (filmDizi(v) && (v.puan != null || (v.olcutler && Object.keys(v.olcutler).length))) kume[v.tur].add(String(v.disId))
    })
    i.docs.forEach((d) => {
      const v = d.data()
      if (!filmDizi(v)) return
      if (v.durum === 'tamamlandi') kume[v.tur].add(String(v.disId))
      else plan[`${v.tur}_${v.disId}`] = [v.baslik || '', v.posterUrl || '', v.alt || '', String(v.yil || '')]
    })
    await ref(uid).set({ sinema: [...kume.sinema], dizi: [...kume.dizi], plan, guncelleme: FieldValue.serverTimestamp() })
    // v351: profil vitrini — profil sayfasının afiş duvarı/sayıları için eserPuanlari'nın sıkıştırılmış aynası
    const vitrin = { sinema: {}, dizi: {}, kitap: {} }
    p.docs.forEach((d) => {
      const v = d.data()
      if (!vitrin[v.tur] || v.disId == null) return
      vitrin[v.tur][String(v.disId)] = vitrinKaydi(v)
    })
    await Promise.all(
      Object.entries(vitrin).map(([tur, kayitlar]) => db.collection('profilVitrini').doc(`${uid}_${tur}`).set({ kayitlar, guncelleme: FieldValue.serverTimestamp() }))
    )
    return g.size + p.size + i.size
  }

  async function herkesiYenidenKur() {
    const kullanicilar = await db.collection('kullanicilar').get()
    let okunan = 0
    for (const k of kullanicilar.docs) okunan += await yenidenKur(k.id).catch(() => 0)
    const ek = ekKurulum ? await ekKurulum().catch((e) => ({ hata: e.message })) : {}
    return { kullanici: kullanicilar.size, okunan, ...ek }
  }

  return {
    // dışarıdan (haftalık sabah görevi) çağrılabilsin
    izlemeOzetleriniYenidenKur: herkesiYenidenKur,

    izlemeOzetiGunluk: onDocumentWritten('gunlukKayitlari/{id}', async (e) => {
      const v = e.data.after.exists ? e.data.after.data() : null
      if (filmDizi(v) && v.olayTuru !== 'baslama' && v.kullaniciId) await izlendi(v.kullaniciId, v.tur, v.disId)
    }),

    izlemeOzetiPuan: onDocumentWritten('eserPuanlari/{id}', async (e) => {
      const once = e.data.before.exists ? e.data.before.data() : null
      const v = e.data.after.exists ? e.data.after.data() : null
      if (filmDizi(v) && v.kullaniciId && (v.puan != null || (v.olcutler && Object.keys(v.olcutler).length))) await izlendi(v.kullaniciId, v.tur, v.disId)
      // v351: profil vitrini (film/dizi/kitap) — afiş duvarı alanları değiştiyse güncelle
      const k = v || once
      if (!k?.kullaniciId || !['sinema', 'dizi', 'kitap'].includes(k.tur) || k.disId == null) return
      const alanlar = ['puan', 'posterUrl', 'baslik', 'alt', 'yil']
      if (once && v && alanlar.every((a) => (once[a] ?? null) === (v[a] ?? null))) return
      await vitrinYaz(k.kullaniciId, k.tur, { kayitlar: { [String(k.disId)]: v ? vitrinKaydi(v) : FieldValue.delete() } })
    }),

    izlemeOzetiIzlenecek: onDocumentWritten('izlenecekler/{id}', async (e) => {
      const once = e.data.before.exists ? e.data.before.data() : null
      const sonra = e.data.after.exists ? e.data.after.data() : null
      const v = sonra || once
      if (!filmDizi(v) || !v.kullaniciId) return
      const anahtar = `${v.tur}_${v.disId}`
      if (!sonra) return yaz(v.kullaniciId, { plan: { [anahtar]: FieldValue.delete() } })
      if (sonra.durum === 'tamamlandi')
        return yaz(v.kullaniciId, { [v.tur]: FieldValue.arrayUnion(String(v.disId)), plan: { [anahtar]: FieldValue.delete() } })
      return yaz(v.kullaniciId, { plan: { [anahtar]: [sonra.baslik || '', sonra.posterUrl || '', sonra.alt || '', String(sonra.yil || '')] } })
    }),

    // Yönetici: tüm özetleri baştan kur (ilk kurulumda bir kez; sonra gerekmez)
    izlemeOzetleriniKur: onCall({ timeoutSeconds: 540, memory: '512MiB' }, async (request) => {
      const uid = request.auth?.uid
      if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli')
      const ben = await db.collection('kullanicilar').doc(uid).get()
      if (ben.data()?.yonetici !== true) throw new HttpsError('permission-denied', 'Yalnızca yönetici')
      return herkesiYenidenKur()
    }),
  }
}
