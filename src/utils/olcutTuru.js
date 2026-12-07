import { collection, addDoc, deleteDoc, deleteField, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, SAAT } from './sureliOnbellek.js'
import { eserOlcutPuanla, eserPuaniGetir, eserPuanla } from './eserPuani.js'
import { kulupOlcutIstatistigi } from '../data/puanOlcutleri.js'

// 📊 Ölçüt Turu (v353) — toplantıdan önce mühürlü ölçütlü puan, toplantı sonunda ölçüt ölçüt açılış.
//   gelecekEtkinlikler/{eid}/onPuanlar/{uid}  → { yildiz, olcutler, yorum, spoiler, sonOlcutler, yayinlandi, zaman }
//        Mühürlü zarf: tur açılana kadar YALNIZCA sahibi okur (kural). olcutler = toplantı öncesi hâli
//        (tur başlayınca donar), sonOlcutler = turda değiştirilenler.
//   gelecekEtkinlikler/{eid}/zarflar/{uid}    → { ad, zaman } (puansız: "kim mühürledi")
//   gelecekEtkinlikler/{eid}/olcutNotlari/{id} → { olcut, uid, ad, metin, zaman } (turda ölçüt başına not)
//   gelecekEtkinlikler/{eid}/oda/durum.olcutTuru → { durum: bos|acik|bitti, sira: [keys]|null, indeks }
//   olcutTuruArsivi/{tur}_{disId}              → tur bitince moderatörün yazdığı kalıcı özet (film sayfası)
// Tur hiç yapılmazsa mühür etkinlikten 2 gün sonra kendiliğinden kalkar (herkes kendi zarfını yayınlar).

export const BOS_OLCUT_TURU = { durum: 'bos', sira: null, indeks: 0 }
const IKI_GUN = 2 * 24 * SAAT

const onPuanRef = (eid, uid) => doc(db, 'gelecekEtkinlikler', eid, 'onPuanlar', uid)

// Mühür hâlâ kapalı mı? (tur açılmadı/bitmedi ve etkinlikten 2 gün geçmedi)
export function muhurluMu(etkinlik, turDurumu = 'bos') {
  if (turDurumu === 'acik' || turDurumu === 'bitti') return false
  const t = etkinlik?.tarih ? new Date(etkinlik.tarih).getTime() : null
  return t == null || Date.now() < t + IKI_GUN
}

export async function olcutTuruDurumuGetir(eid) {
  try {
    const s = await getDoc(doc(db, 'gelecekEtkinlikler', eid, 'oda', 'durum'))
    return { ...BOS_OLCUT_TURU, ...(s.exists() ? s.data().olcutTuru || {} : {}) }
  } catch {
    return BOS_OLCUT_TURU
  }
}

export async function zarfimiGetir(eid, uid) {
  const s = await getDoc(onPuanRef(eid, uid))
  return s.exists() ? s.data() : null
}

// Zarfı mühürle / güncelle (yalnızca tur başlamadan). veri: { yildiz?, olcutler?, yorum?, spoiler? }
export async function zarfiMuhurle(eid, uid, ad, veri) {
  const temiz = {}
  if (veri.yildiz !== undefined) temiz.yildiz = veri.yildiz
  if (veri.olcutler !== undefined) {
    const o = {}
    Object.entries(veri.olcutler || {}).forEach(([k, v]) => typeof v === 'number' && v >= 0.5 && v <= 5 && (o[k] = v))
    temiz.olcutler = o
  }
  if (veri.yorum !== undefined) temiz.yorum = String(veri.yorum || '').slice(0, 1000)
  if (veri.spoiler !== undefined) temiz.spoiler = !!veri.spoiler
  await setDoc(onPuanRef(eid, uid), { ...temiz, zaman: serverTimestamp() }, { merge: true })
  await setDoc(doc(db, 'gelecekEtkinlikler', eid, 'zarflar', uid), { ad: String(ad || 'Üye').slice(0, 60), zaman: serverTimestamp() })
}

export function zarflariDinle(eid, cb, hataCb) {
  return onSnapshot(
    collection(db, 'gelecekEtkinlikler', eid, 'zarflar'),
    (s) => cb(Object.fromEntries(s.docs.map((d) => [d.id, d.data().ad || 'Üye']))),
    hataCb
  )
}

// Turda bir ölçütü yeniden puanla (v = null → ilk puana dön).
export function olcutuGuncelle(eid, uid, key, v) {
  return setDoc(onPuanRef(eid, uid), { sonOlcutler: { [key]: v == null ? deleteField() : v } }, { merge: true })
}

export const sonDeger = (p, key) => (p?.sonOlcutler && typeof p.sonOlcutler[key] === 'number' ? p.sonOlcutler[key] : p?.olcutler?.[key] ?? null)
export const sonHali = (p) => {
  const o = { ...(p?.olcutler || {}) }
  Object.entries(p?.sonOlcutler || {}).forEach(([k, v]) => typeof v === 'number' && (o[k] = v))
  return o
}

// --- Ölçüt notları (turdaki sohbetin yazılı izi) ---
export function olcutNotlariniDinle(eid, cb, hataCb) {
  return onSnapshot(
    collection(db, 'gelecekEtkinlikler', eid, 'olcutNotlari'),
    (s) =>
      cb(
        s.docs
          .map((d) => ({ id: d.id, ...d.data(), ms: d.data().zaman?.toMillis?.() ?? Date.now() }))
          .sort((a, b) => a.ms - b.ms)
      ),
    hataCb
  )
}
export const olcutNotuEkle = (eid, uid, ad, olcut, metin) =>
  addDoc(collection(db, 'gelecekEtkinlikler', eid, 'olcutNotlari'), {
    olcut,
    uid,
    ad: String(ad || 'Üye').slice(0, 60),
    metin: String(metin).trim().slice(0, 500),
    zaman: serverTimestamp(),
  })
export const olcutNotuSil = (eid, id) => deleteDoc(doc(db, 'gelecekEtkinlikler', eid, 'olcutNotlari', id))

// Tur sırası: tüm ölçütler; en çok ayrışılandan başlar, puanı olmayanlar sona (form sırasıyla).
export function turSirasiKur(olcutKeyleri, onPuanlar) {
  const { ayrisma } = kulupOlcutIstatistigi(Object.values(onPuanlar).map((p) => ({ olcutler: p.olcutler || {} })))
  const sapma = Object.fromEntries(ayrisma.map((a) => [a.key, a.sapma]))
  const sayi = (k) => Object.values(onPuanlar).filter((p) => typeof p.olcutler?.[k] === 'number').length
  const keyler = [...olcutKeyleri]
  Object.values(onPuanlar).forEach((p) => Object.keys(p.olcutler || {}).forEach((k) => !keyler.includes(k) && keyler.push(k)))
  return keyler
    .map((k, i) => ({ k, i, s: sapma[k] ?? -1, n: sayi(k) }))
    .sort((a, b) => (b.n > 0) - (a.n > 0) || b.s - a.s || a.i - b.i)
    .map((x) => x.k)
}

// Uzlaşı etiketi (5 yıldız ölçeğinde en yüksek − en düşük).
export function uzlasmaEtiketi(degerler) {
  if (degerler.length < 2) return null
  const fark = Math.max(...degerler) - Math.min(...degerler)
  if (fark <= 0.5) return { ad: 'Uzlaşı', renk: '#7bd88f' }
  if (fark <= 1.5) return { ad: 'Yakın pencereler', renk: '#ffd84d' }
  if (fark <= 2.5) return { ad: 'Farklı pencereler', renk: '#ffb15c' }
  return { ad: 'Tam ayrışma', renk: '#ff7a7a' }
}

// Kendi zarfımı film sayfama işle (tur bitince ya da mühür kendiliğinden kalkınca; bir kez).
export async function zarfimiYayinla(etkinlik, uid, zarf, meta) {
  if (!zarf || zarf.yayinlandi) return false
  const tur = etkinlik.eserTur || 'sinema'
  const disId = etkinlik.eserTmdbId
  const son = sonHali(zarf)
  if (Object.keys(son).length > 0) {
    await eserOlcutPuanla(tur, disId, uid, { olcutler: son, yorum: zarf.yorum || '', spoiler: !!zarf.spoiler, meta })
  }
  if (typeof zarf.yildiz === 'number') {
    const mevcut = await eserPuaniGetir(tur, disId, uid).catch(() => null)
    if (mevcut?.puan == null) await eserPuanla(tur, disId, zarf.yildiz, { uid }, meta)
  }
  await setDoc(onPuanRef(etkinlik.id, uid), { yayinlandi: true }, { merge: true })
  return true
}

// --- Kalıcı arşiv (moderatör, tur bitince) ---
export async function arsivYaz(etkinlik, sira, onPuanlar, adlar, notlar) {
  const tur = etkinlik.eserTur || 'sinema'
  const kisiler = {}
  Object.entries(onPuanlar).forEach(([uid, p]) => {
    if (!p.olcutler && !p.sonOlcutler) return
    kisiler[uid] = { ad: adlar[uid] || 'Üye', once: p.olcutler || {}, sonra: sonHali(p) }
  })
  const notMap = {}
  notlar.forEach((n) => {
    if (!notMap[n.olcut]) notMap[n.olcut] = []
    notMap[n.olcut].push({ ad: n.ad, metin: n.metin })
  })
  await setDoc(doc(db, 'olcutTuruArsivi', `${tur}_${Number(etkinlik.eserTmdbId)}`), {
    etkinlikId: etkinlik.id,
    tur,
    disId: Number(etkinlik.eserTmdbId),
    baslik: etkinlik.eserBaslik || '',
    kulup: etkinlik.topluluklAd || '',
    tarih: etkinlik.tarih || '',
    sira,
    kisiler,
    notlar: notMap,
    zaman: serverTimestamp(),
  })
  onbellegiTemizle('olcutTuruArsivi')
}

export function arsivGetir(tur, disId) {
  return onbellekli('olcutTuruArsivi', `${tur}_${disId}`, 6 * SAAT, async () => {
    const s = await getDoc(doc(db, 'olcutTuruArsivi', `${tur}_${Number(disId)}`))
    return s.exists() ? s.data() : null
  })
}
