import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from './sureliOnbellek.js'
import { gorunenAdGetir } from './gorunenAd.js'
import { kitabinSahipleriniBul } from './raf.js'

export async function kitapIstegiOlustur(kullanici, profil, { disId, baslik, alt, posterUrl, not: notMetni }) {
  onbellegiTemizle('kitapIstekleri')
  const ref = await addDoc(collection(db, 'kitapIstekleri'), {
    isteyenId: kullanici.uid,
    isteyenAdi: gorunenAdGetir(profil, kullanici.displayName),
    isteyenSehir: profil?.sehir || '',
    disId,
    baslik,
    alt: alt || '',
    posterUrl: posterUrl || '',
    not: notMetni || '',
    durum: 'acik',
    olusturmaTarihi: serverTimestamp(),
  })
  return ref.id
}

// Ana sayfa widget'ı yalnızca açık/ödünçteki istekleri gösterir → kapananları okumaz, 10 dk önbellek.
export function aktifKitapIstekleriniGetir() {
  return onbellekli('kitapIstekleri', 'aktif', 10 * DAKIKA, async () => {
    const snap = await getDocs(query(collection(db, 'kitapIstekleri'), where('durum', 'in', ['acik', 'oduncte'])))
    const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    return liste.sort((a, b) => (b.olusturmaTarihi?.toMillis?.() || 0) - (a.olusturmaTarihi?.toMillis?.() || 0))
  })
}

export async function kitapIstekleriGetir() {
  const q = query(collection(db, 'kitapIstekleri'), orderBy('olusturmaTarihi', 'desc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

export async function kitapIstegiKapat(id) {
  onbellegiTemizle('kitapIstekleri')
  await updateDoc(doc(db, 'kitapIstekleri', id), { durum: 'kapandi' })
}

// v2 — ödünç verme akışı. Durum: 'acik' → 'oduncte' → 'tamamlandi'.
export async function kitapOduncVer(istekId, kullanici, profil, iadeTarihiISO) {
  onbellegiTemizle('kitapIstekleri')
  await updateDoc(doc(db, 'kitapIstekleri', istekId), {
    durum: 'oduncte',
    oduncVerenId: kullanici.uid,
    oduncVerenAdi: gorunenAdGetir(profil, kullanici.displayName),
    iadeTarihi: iadeTarihiISO,
    oduncVerildigiTarihi: serverTimestamp(),
    iadeHatirlatmaGonderildi: false,
  })
}

export async function kitapIadeEdildi(istekId) {
  onbellegiTemizle('kitapIstekleri')
  await updateDoc(doc(db, 'kitapIstekleri', istekId), { durum: 'tamamlandi' })
}

// v3 — Profil > Ödünç Kitaplar sekmesi ve itibar sayısı için.
export function oduncVerdiklerimiGetir(uid) {
  return onbellekli('kitapIstekleri', `veren_${uid}`, 15 * DAKIKA, async () => {
    const q = query(collection(db, 'kitapIstekleri'), where('oduncVerenId', '==', uid))
    const snap = await getDocs(q)
    const liste = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    liste.sort((a, b) => (b.oduncVerildigiTarihi?.toMillis?.() || 0) - (a.oduncVerildigiTarihi?.toMillis?.() || 0))
    return liste
  })
}

export function oduncAldiklarimiGetir(uid) {
  return onbellekli('kitapIstekleri', `isteyen_${uid}`, 15 * DAKIKA, async () => {
    const q = query(collection(db, 'kitapIstekleri'), where('isteyenId', '==', uid))
    const snap = await getDocs(q)
    const liste = snap.docs.filter((d) => d.data().durum !== 'acik').map((d) => ({ id: d.id, ...d.data() }))
    liste.sort((a, b) => (b.oduncVerildigiTarihi?.toMillis?.() || 0) - (a.oduncVerildigiTarihi?.toMillis?.() || 0))
    return liste
  })
}

// Basit bir güven göstergesi — kaç kez ödünç verdiği (durumdan bağımsız,
// ödünç vermeyi kabul etmiş olması zaten anlamlı).
// Aynı sorgu oduncVerdiklerimiGetir ile ortak → ayrıca okumaz, önbellekteki listenin boyunu döner.
export async function itibarSayisiGetir(uid) {
  return (await oduncVerdiklerimiGetir(uid)).length
}

export async function kitapIstegiSil(id) {
  onbellegiTemizle('kitapIstekleri')
  await deleteDoc(doc(db, 'kitapIstekleri', id))
}

// Bir istek kartında "X kişi bu kitaba sahip" göstermek için — kitabinSahipleriniBul'u
// (raf.js) doğrudan yeniden kullanıyor, ayrı bir mekanizma yok.
export { kitabinSahipleriniBul }
