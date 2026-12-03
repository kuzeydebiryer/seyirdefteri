import { addDoc, collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase.js'

// ⚡ Hızlı anket (Sinema Odası). Daily mesajları yerine Firestore: sonradan katılan da görür,
// tek oy kuralla garanti edilir, sonuçlar kalıcıdır.
//   gelecekEtkinlikler/{id}/anketler/{aid}          → { soru, secenekler[], durum: 'acik'|'bitti', sonuclar[], kaynak, olusturanId, olusturma }
//   gelecekEtkinlikler/{id}/anketler/{aid}/oylar/{uid} → { secenek (indeks), ad, zaman }

export function anketleriDinle(eid, cb, hataCb) {
  return onSnapshot(
    query(collection(db, 'gelecekEtkinlikler', eid, 'anketler'), orderBy('olusturma', 'desc')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    hataCb
  )
}

export function anketOylariniDinle(eid, aid, cb, hataCb) {
  return onSnapshot(
    collection(db, 'gelecekEtkinlikler', eid, 'anketler', aid, 'oylar'),
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
    hataCb
  )
}

export function anketOlustur(eid, uid, { soru, secenekler, kaynak = '' }) {
  return addDoc(collection(db, 'gelecekEtkinlikler', eid, 'anketler'), {
    soru: String(soru).slice(0, 200),
    secenekler: secenekler.map((s) => String(s).slice(0, 80)).slice(0, 5),
    durum: 'acik',
    sonuclar: [],
    kaynak: String(kaynak).slice(0, 60),
    olusturanId: uid,
    olusturma: serverTimestamp(),
  })
}

export const anketeOyVer = (eid, aid, uid, ad, secenek) =>
  setDoc(doc(db, 'gelecekEtkinlikler', eid, 'anketler', aid, 'oylar', uid), { secenek, ad: String(ad || 'Üye').slice(0, 60), zaman: serverTimestamp() })

// Bitirirken sonuçlar (seçenek başına oy sayısı) ankete yazılır — kalıcı kayıt.
export function anketiBitir(eid, aid, sonuclar) {
  return updateDoc(doc(db, 'gelecekEtkinlikler', eid, 'anketler', aid), { durum: 'bitti', sonuclar })
}

export function oySay(secenekSayisi, oylar) {
  const s = Array(secenekSayisi).fill(0)
  oylar.forEach((o) => {
    if (Number.isInteger(o.secenek) && o.secenek >= 0 && o.secenek < secenekSayisi) s[o.secenek]++
  })
  return s
}
