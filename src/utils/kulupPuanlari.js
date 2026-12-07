import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA } from './sureliOnbellek.js'
import { gorunenAdGetir } from './gorunenAd.js'
import { eserPuaniGetir } from './eserPuani.js'
import { elestirileriGetir } from './elestiri.js'
import { gelecekEtkinlikOlustur } from './gelecekEtkinlik.js'

// Bir kulüp etkinliğindeki eserin puanlarını, üyelerin ZATEN verdiği puanlardan
// (eserPuanlari — film sayfasındaki yıldızlar) kendiliğinden çeker; ayrıca
// girilmiş Eleştirmen cümlesi (elestiriler) varsa onu da ekler. Böylece kimsenin
// puanı ikinci kez girmesi gerekmez, üye puanını sonradan değiştirirse vitrin de
// güncellenir. Elestiri belgesinde ayrı bir puan varsa o önceliklidir.

// Üye listesi + profiller sayfa ömrü boyunca önbellekte: üyeler nadiren
// değişir, ama her anasayfa gösteriminde yeniden okumak gereksiz maliyet.
const uyeOnbellegi = new Map()

export async function kulupUyeleriniGetir(topluluklId) {
  if (uyeOnbellegi.has(topluluklId)) return uyeOnbellegi.get(topluluklId)
  const vaat = (async () => {
    const snap = await getDocs(collection(db, 'topluluklar', topluluklId, 'uyeler'))
    const profiller = await Promise.all(
      snap.docs.map(async (d) => {
        const p = await getDoc(doc(db, 'kullanicilar', d.id))
        return { uid: d.id, ...(p.exists() ? p.data() : { adSoyad: 'Bilinmeyen' }) }
      })
    )
    return profiller
  })()
  uyeOnbellegi.set(topluluklId, vaat)
  vaat.catch(() => uyeOnbellegi.delete(topluluklId))
  return vaat
}

// Ana sayfa vitrini birkaç etkinlik × üye sayısı kadar puan okuyor → 30 dk önbellek.
// Puan/eleştiri yazılınca (eserPuani.js, elestiri.js) 'kulupPuanlari' temizlenir.
// v351: önce sunucudaki hazır özet (kulupPuanOzetleri/{etkinlikId}, Cloud Function'larla güncel) → 1 okuma.
// taze: true → özet beklemeden doğrudan hesapla (kişi kendi eleştirisini kaydettiği anda).
export function kulupPuanlariniGetir(etkinlik, { taze = false } = {}) {
  if (!etkinlik?.id || taze) return kulupPuanlariniOku(etkinlik)
  return onbellekli('kulupPuanlari', `${etkinlik.id}_${etkinlik.eserTmdbId}`, 30 * DAKIKA, async () => {
    try {
      const oz = await getDoc(doc(db, 'kulupPuanOzetleri', etkinlik.id))
      if (oz.exists() && String(oz.data().eserTmdbId) === String(etkinlik.eserTmdbId)) return oz.data().liste || []
    } catch {
      /* özet yoksa hesapla */
    }
    return kulupPuanlariniOku(etkinlik)
  })
}

async function kulupPuanlariniOku(etkinlik) {
  const disId = etkinlik.eserTmdbId
  if (!etkinlik.topluluklId || !disId || !etkinlik.eserTur) return []
  const [uyeler, elestiriler] = await Promise.all([
    kulupUyeleriniGetir(etkinlik.topluluklId),
    elestirileriGetir(etkinlik.id).catch(() => []),
  ])
  const puanlar = await Promise.all(uyeler.map((u) => eserPuaniGetir(etkinlik.eserTur, disId, u.uid).catch(() => null)))

  const liste = []
  uyeler.forEach((u, i) => {
    const el = elestiriler.find((e) => e.kullaniciId === u.uid)
    const puan = el?.puan ?? puanlar[i]?.puan ?? null
    const olcutVar = puanlar[i]?.olcutler && Object.keys(puanlar[i].olcutler).length > 0
    if (puan == null && !el?.cumle && !olcutVar) return
    liste.push({
      kullaniciId: u.uid,
      kullaniciAdi: gorunenAdGetir(u),
      kullaniciAdiKisa: u.kullaniciAdi || '',
      avatarUrl: u.avatarUrl || '',
      puan,
      cumle: el?.cumle || '',
      elestiriVar: !!el,
      olcutler: puanlar[i]?.olcutler || null,
      olcutYorum: puanlar[i]?.olcutSpoiler ? '' : puanlar[i]?.olcutYorum || '',
    })
  })
  return liste
}

// Film sayfasındaki "Kulüp Eleştirmenleri" panelinden: o film için topluluğun
// etkinliği zaten varsa tarihini günceller, yoksa yeni "Gelecek Etkinlik"
// oluşturur (aynı filme iki etkinlik açılmasın). Dönen değer { id, yeniMi }.
export async function filmEtkinligiKaydet({ topluluk, eser, tarih, kullanici }) {
  const mevcutSnap = await getDocs(
    query(collection(db, 'gelecekEtkinlikler'), where('topluluklId', '==', topluluk.id), where('eserTmdbId', '==', eser.eserTmdbId))
  )
  if (!mevcutSnap.empty) {
    const ref = mevcutSnap.docs[0].ref
    await updateDoc(ref, { tarih })
    onbellegiTemizle('gelecekEtkinlikler')
    return { id: ref.id, yeniMi: false }
  }
  await gelecekEtkinlikOlustur(topluluk.id, {
    baslik: `${eser.eserBaslik} — Film İnceleme`,
    aciklama: '',
    tarih,
    eser,
    topluluk,
    kullanici,
  })
  return { yeniMi: true }
}

export async function filmEtkinligiGetir(topluluklId, tmdbId) {
  const snap = await getDocs(
    query(collection(db, 'gelecekEtkinlikler'), where('topluluklId', '==', topluluklId), where('eserTmdbId', '==', Number(tmdbId)))
  )
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() }
}
