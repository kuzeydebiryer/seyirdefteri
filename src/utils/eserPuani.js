import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellegiTemizle } from './sureliOnbellek.js'
import { eserIstatistikGuncelle, eserIstatistiktenPuanCikar } from './eserIstatistik.js'

// Bir esere (günce yazmadan) doğrudan verilen puan. Doküman ID'si
// `${tur}_${disId}_${uid}` olarak sabit — bir kullanıcı bir esere tek puan verebiliyor,
// tekrar puanladığında üzerine yazılıyor. Başlık/poster de kaydediliyor ki profildeki
// "İzlediklerim/Okuduklarım" bunları ekstra bir TMDB/Google Books isteği yapmadan gösterebilsin.
export async function eserPuanla(tur, disId, puan, kullanici, { baslik, alt, posterUrl, yil, turler } = {}) {
  onbellegiTemizle('kulupPuanlari')
  onbellegiTemizle('eserPuanlarim')
  onbellegiTemizle('izlenenler')
  const disIdNormal = tur === 'kitap' ? disId : Number(disId)
  const id = `${tur}_${disIdNormal}_${kullanici.uid}`
  const ref = doc(db, 'eserPuanlari', id)

  // Özet kaydını (eserIstatistikleri) doğru güncelleyebilmek için, aynı kullanıcı
  // bu esere daha önce puan verdiyse eski puanı öğrenmemiz gerekiyor (fark kadar
  // güncellemek için) — aksi hâlde her yeniden puanlamada sayaç yanlışlıkla artardı.
  const oncekiSnap = await getDoc(ref)
  const oncekiVeri = oncekiSnap.exists() ? oncekiSnap.data() : null
  const eskiPuan = oncekiVeri?.puan ?? null

  await setDoc(
    ref,
    {
      tur,
      disId: disIdNormal,
      kullaniciId: kullanici.uid,
      puan,
      baslik: baslik || '',
      alt: alt || '',
      yil: yil || '',
      turler: turler || '',
      posterUrl: posterUrl || '',
      tarih: serverTimestamp(),
    },
    { merge: true }
  )

  await eserIstatistikGuncelle(tur, disIdNormal, { baslik, alt, posterUrl, yil }, puan, eskiPuan)

  // Zaten bu dokümanı okuduk (yukarıda) — çağıran taraf "günlük kaydı var mı"
  // gibi bir kontrol için ayrıca eserPuaniGetir çağırmasın diye (Letterboxd
  // içe aktarımı gibi toplu işlemlerde bu, satır başına bir okumayı tamamen
  // ortadan kaldırıyor) o veriyi burada geri veriyoruz.
  return { oncekiVeri }
}

// Bu esere ait "eserPuanlari" kaydını, aynı ID'yi yeniden hesaplamadan
// doğrudan okumak için (içe aktarma sırasında "zaten günlüğü var mı"
// kontrolü ve gunlukVar işaretleme için kullanılıyor).
export async function eserPuaniGetir(tur, disId, uid) {
  const disIdNormal = tur === 'kitap' ? disId : Number(disId)
  const snap = await getDoc(doc(db, 'eserPuanlari', `${tur}_${disIdNormal}_${uid}`))
  return snap.exists() ? snap.data() : null
}

// Bir günlük kaydı (gunlukKayitlari) bu esere gerçekten eklendiğinde işaretlemek
// için — Yılın Özeti, "eserPuanlari.tarih" (ki bu sadece PUANLAMA/İÇE AKTARMA
// ANI'nı taşır, gerçek izleme tarihini değil) üzerinden bir eseri ikinci kez
// saymasın diye bunu kontrol ediyor. Bu alan olmadan, Letterboxd içe aktarımı
// gibi toplu işlemler her esere "bugün izlendi" gibi yanlış bir kayıt daha
// eklemiş gibi görünüyordu (bkz. Yılın Özeti'nde 3000+ film tek yılda toplanma
// hatası).
export async function eserPuanindaGunlukVarIsaretle(tur, disId, uid) {
  const disIdNormal = tur === 'kitap' ? disId : Number(disId)
  await updateDoc(doc(db, 'eserPuanlari', `${tur}_${disIdNormal}_${uid}`), { gunlukVar: true })
}

// Kullanıcının bir esere doğrudan verdiği puanı kaldırır. Kayıt SİLİNMEZ, puanı boşaltılır:
// eser "İzlediklerim/Okuduklarım"da puansız olarak kalır (izlenme tarihi, günce işareti korunur).
// Özet istatistikten de eski puan ve sayaç düşülür.
// Dönüş: true = kaldırıldı, false = doğrudan puan yoktu (puan bir günceden/listeden geliyor olabilir).
export async function eserPuaniniKaldir(tur, disId, uid) {
  onbellegiTemizle('kulupPuanlari')
  onbellegiTemizle('eserPuanlarim')
  onbellegiTemizle('izlenenler')
  const disIdNormal = tur === 'kitap' ? disId : Number(disId)
  const ref = doc(db, 'eserPuanlari', `${tur}_${disIdNormal}_${uid}`)
  const snap = await getDoc(ref)
  const eskiPuan = snap.exists() ? snap.data().puan : null
  if (eskiPuan == null) return false
  await updateDoc(ref, { puan: null })
  await eserIstatistiktenPuanCikar(tur, disIdNormal, eskiPuan)
  return true
}

// 📊 Ölçütlü puan: aynı eserPuanlari belgesine `olcutler` haritası, ortalaması, kısa yorum ve
// spoiler işareti eklenir. Genel puan (puan) ayrı kalır — ikisinin farkı ayrıca saklanır.
// Belge yoksa (yıldız verilmeden ölçüt puanlandıysa) puansız olarak oluşturulur.
export async function eserOlcutPuanla(tur, disId, uid, { olcutler, yorum = '', spoiler = false, meta = {} }) {
  onbellegiTemizle('kulupPuanlari')
  onbellegiTemizle('eserPuanlarim')
  onbellegiTemizle('izlenenler')
  const disIdNormal = tur === 'kitap' ? disId : Number(disId)
  const ref = doc(db, 'eserPuanlari', `${tur}_${disIdNormal}_${uid}`)
  const temiz = {}
  Object.entries(olcutler || {}).forEach(([k, v]) => {
    if (typeof v === 'number' && v >= 0.5 && v <= 5) temiz[k] = v
  })
  const degerler = Object.values(temiz)
  const ortalama = degerler.length ? Math.round((degerler.reduce((t, x) => t + x, 0) / degerler.length) * 100) / 100 : null
  const snap = await getDoc(ref)
  const genel = snap.exists() ? snap.data().puan ?? null : null
  const veri = {
    kullaniciId: uid,
    olcutler: temiz,
    olcutOrtalamasi: ortalama,
    olcutFarki: genel != null && ortalama != null ? Math.round((genel - ortalama) * 100) / 100 : null,
    olcutYorum: String(yorum || '').slice(0, 1000),
    olcutSpoiler: !!spoiler,
    olcutTarihi: serverTimestamp(),
  }
  if (!snap.exists()) {
    Object.assign(veri, {
      tur,
      disId: disIdNormal,
      puan: null,
      baslik: meta.baslik || '',
      alt: meta.alt || '',
      yil: meta.yil || '',
      turler: meta.turler || '',
      posterUrl: meta.posterUrl || '',
      tarih: serverTimestamp(),
    })
  }
  await setDoc(ref, veri, { merge: true })
  return { olcutOrtalamasi: ortalama }
}
