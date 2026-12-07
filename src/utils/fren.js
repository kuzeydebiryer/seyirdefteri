import { useEffect, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekCarpaniAyarla } from './sureliOnbellek.js'

// 🛑 Okuma freni — istemci tarafı. sistem/fren belgesini (functions/okumaFreni.js saatte bir yazar)
// 10 dakikada bir okur (localStorage'da tutulur → sayfa açılışlarında tekrar okunmaz).
//   seviye 1: önbellek süreleri 4×    seviye 2: 12× + ağır bölümler gizlenir (useFren().agirKapali)
const ANAHTAR = 'okumaFreni_durum'
const SURE = 10 * 60 * 1000
const CARPANLAR = { 0: 1, 1: 4, 2: 12 }
let bellek = null
let ucusta = null
const dinleyiciler = new Set()

function uygula(d) {
  bellek = d
  onbellekCarpaniAyarla(CARPANLAR[d?.seviye || 0])
  dinleyiciler.forEach((f) => f(d))
}

export function frenDurumunuGetir({ taze = false } = {}) {
  if (!taze && bellek && bellek.zaman + SURE > Date.now()) return Promise.resolve(bellek)
  if (!taze) {
    try {
      const k = JSON.parse(localStorage.getItem(ANAHTAR) || 'null')
      if (k && k.zaman + SURE > Date.now()) {
        uygula(k)
        return Promise.resolve(k)
      }
    } catch {
      /* yok say */
    }
  }
  if (ucusta) return ucusta
  ucusta = getDoc(doc(db, 'sistem', 'fren'))
    .then((s) => {
      const v = s.exists() ? s.data() : {}
      const d = {
        seviye: v.seviye || 0,
        okuma: v.okuma || 0,
        gun: v.gun || '',
        otomatik: v.otomatik !== false,
        esikler: v.esikler || { sari: 60000, kirmizi: 150000 },
        gecmis: v.gecmis || {},
        zaman: Date.now(),
      }
      try {
        localStorage.setItem(ANAHTAR, JSON.stringify(d))
      } catch {
        /* yok say */
      }
      uygula(d)
      return d
    })
    .catch(() => bellek || { seviye: 0 })
    .finally(() => (ucusta = null))
  return ucusta
}

export function useFren() {
  const [d, setD] = useState(bellek)
  useEffect(() => {
    dinleyiciler.add(setD)
    frenDurumunuGetir().then(setD)
    return () => dinleyiciler.delete(setD)
  }, [])
  const seviye = d?.seviye || 0
  return { seviye, agirKapali: seviye >= 2, durum: d }
}

// Yönetici: elle seviye / eşik (aynı gün geçerli; gece yarısı otomatiğe döner)
export async function freniAyarla(veri) {
  await setDoc(doc(db, 'sistem', 'fren'), veri, { merge: true })
  return frenDurumunuGetir({ taze: true })
}
