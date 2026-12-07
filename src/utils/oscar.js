// Ödül Yolculuğu — Oscar/BAFTA/Golden Globe/Emmy hepsi bu AYNI mekanizmayı
// (sezon+kategori+aday, tahmin, kilitleme, Kahin) paylaşıyor — torenTuru
// alanıyla ayrılıyorlar. Koleksiyon adları tarihsel nedenlerle hâlâ
// "oscar*" (ilk kurulduğunda sadece Oscar vardı) ama artık dört ödül türünü
// de barındırıyor — yeniden adlandırmak var olan veriyi taşımayı
// gerektirirdi, bunun yerine mevcut adlar korunup genelleştirildi.
// Eski (torenTuru'süz) kayıtlar Oscar sayılıyor (bkz. aşağıdaki || 'oscar').

import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { gorunenAdGetir } from './gorunenAd.js'
import { onbellekli, onbellegiTemizle, SAAT } from './sureliOnbellek.js'

// Sezon listesi nadiren değişir; ana sayfadaki ödül vitrinleri her tören türü için ayrı ayrı
// istiyordu (6 kez tüm koleksiyon). Artık tek okuma, 1 saat önbellek; yazınca temizlenir.
const SEZON_ONB = 'oscarSezonlari'
const sezonlariTemizle = () => onbellegiTemizle(SEZON_ONB)
function sezonlariOku() {
  return onbellekli(SEZON_ONB, 'tum', SAAT, async () => {
    const snap = await getDocs(query(collection(db, 'oscarSezonlari'), orderBy('olusturmaTarihi', 'desc')))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

export async function sezonOlustur(kullanici, { ad, torenTarihi, torenTuru }) {
  const ref = await addDoc(collection(db, 'oscarSezonlari'), {
    ad,
    torenTarihi,
    torenTuru: torenTuru || 'oscar',
    kilitli: false,
    olusturanId: kullanici.uid,
    olusturmaTarihi: serverTimestamp(),
  })
  sezonlariTemizle()
  return ref.id
}

// En son oluşturulan sezonu getirir — bu, "aktif" sezon olarak kabul edilir.
// Şimdilik tek bir aktif sezon varsayımıyla en basit hâliyle bırakıldı;
// geçmiş sezonlar Faz 3'te "arşiv" (sadece kazananlar) olarak ayrıca tutulacak.
// torenTuru'ye göre client-side filtreleniyor (Firestore where'e taşımak
// yeni bir bileşik indeks gerektirirdi — sezon sayısı zaten çok az, tüm
// koleksiyonu çekmek maliyetsiz).
// taze: true → önbelleği atla (tahmin sayfası kilit durumunu güncel görsün).
export async function aktifSezonuGetir(torenTuru = 'oscar', { taze = false } = {}) {
  if (taze) sezonlariTemizle()
  const tum = await sezonlariOku()
  return tum.find((s) => (s.torenTuru || 'oscar') === torenTuru) || null
}

export async function kategoriEkle(sezonId, { ad, sira, tur }) {
  const ref = await addDoc(collection(db, 'oscarKategorileri'), { sezonId, ad, sira: sira ?? 0, ...(tur ? { tur } : {}) })
  return { id: ref.id }
}

// 🎬/📺 Altın Küre gibi hem film hem dizi ödülü veren törenlerde kategori hangi bölüme ait?
// Öncelik: elle/toplu eklemede kaydedilen kategori.tur → kategori adı → adayların çoğunluğu.
const DIZI_DESENI = /dizi|tv|televizyon|mini ?seri|antoloji|series|television|podcast|stand-?up|talk show|reality/
export function kategoriTuruTahmin(ad) {
  return DIZI_DESENI.test(String(ad || '').toLocaleLowerCase('tr-TR')) ? 'dizi' : 'film'
}
export function kategoriTuru(kategori, adaylari = []) {
  if (kategori?.tur === 'film' || kategori?.tur === 'dizi') return kategori.tur
  if (kategoriTuruTahmin(kategori?.ad) === 'dizi') return 'dizi'
  const dizi = adaylari.filter((a) => a.tur === 'dizi').length
  return adaylari.length > 0 && dizi > adaylari.length / 2 ? 'dizi' : 'film'
}
export async function kategoriTurunuAyarla(kategoriId, tur) {
  await updateDoc(doc(db, 'oscarKategorileri', kategoriId), { tur })
}

export async function kategoriSil(kategoriId) {
  const adaylarSnap = await getDocs(query(collection(db, 'oscarAdaylari'), where('kategoriId', '==', kategoriId)))
  await Promise.all(adaylarSnap.docs.map((d) => deleteDoc(d.ref)))
  await deleteDoc(doc(db, 'oscarKategorileri', kategoriId))
}

// 🏆 Kategoriler, eklenme sırasından bağımsız olarak törenlerdeki alışılmış sırayla gösterilir:
// önce büyük ödüller (film, yönetmen, oyunculuk, senaryo), sonra tür ödülleri, sonra teknik
// dallar, en sonda müzik ve kısa filmler. Tanınmayan kategori adları sondadır (kendi sıralarıyla).
// Her desen kategori adının küçük harfli hâlinde aranır; ilk eşleşen sıra numarasını verir.
const KATEGORI_SIRASI = [
  [/oyuncu kadrosu|kast|casting|ensemble/, 30],
  [/kısa/, 95],
  [/yardımcı.*(erkek|aktör)|supporting actor/, 14],
  [/yardımcı.*(kadın|aktris)|supporting actress/, 15],
  [/genç oyuncu|young/, 16],
  [/(erkek oyuncu|aktör|\bactor\b)/, 12],
  [/(kadın oyuncu|aktris|actress)/, 13],
  [/yönetmen(?!i)|director\b|directing/, 11],
  [/özgün senaryo|original screenplay/, 20],
  [/uyarlama senaryo|adapted screenplay/, 21],
  [/senaryo|screenplay|writing/, 22],
  [/görüntü|sinematografi|cinematography/, 40],
  [/kurgu|editing/, 41],
  [/prodüksiyon tasarım|sanat tasarım|sanat yönetim|production design/, 42],
  [/kostüm|costume/, 43],
  [/makyaj|saç|makeup/, 44],
  [/\bses\b|sound/, 45],
  [/görsel efekt|visual effects/, 46],
  [/dublör|stunt/, 47],
  [/film müziği|özgün müzik|original score|\bmüzik\b|score/, 60],
  [/şarkı|song/, 61],
  [/animasyon|animated/, 25],
  [/uluslararası|yabancı dil|international|foreign/, 26],
  [/belgesel|documentary/, 27],
  [/komedi|comedy|müzikal/, 2],
  [/drama/, 1],
  [/mini dizi|limited|antoloji/, 3],
  [/\bfilm\b|picture|\bdizi/, 0],
]
export function kategoriSiraPuani(ad) {
  const k = String(ad || '').toLocaleLowerCase('tr-TR')
  for (const [desen, puan] of KATEGORI_SIRASI) if (desen.test(k)) return puan
  return 100
}

export async function kategorilerGetir(sezonId) {
  const q = query(collection(db, 'oscarKategorileri'), where('sezonId', '==', sezonId), orderBy('sira', 'asc'))
  const snap = await getDocs(q)
  const liste = snap.docs.map((d, i) => ({ id: d.id, ...d.data(), _i: i }))
  liste.sort((a, b) => kategoriSiraPuani(a.ad) - kategoriSiraPuani(b.ad) || a._i - b._i)
  return liste.map(({ _i, ...k }) => k)
}

// tmdbId: film/dizi bazlı adaylarda (En İyi Film/Dizi gibi) zorunlu. tur:
// 'film' ya da 'dizi' — hangi sayfaya link verileceğini belirliyor (TMDB'de
// film ve dizi ID uzayları birbirinden bağımsız, aynı sayı farklı bir şeye
// ait olabilir, bu yüzden ayırt etmek şart). kisiTmdbId: oyunculuk/
// yönetmenlik kategorilerinde kişinin kendisini birincil aday yapmak için —
// bu durumda tmdbId hâlâ verilir (afiş yerine kişi fotoğrafı öncelikli gösterilir)
// ama esas kimlik kişi olur, filmBasligi ise "hangi film için aday olduğu" bilgisidir.
export async function adayEkle(sezonId, kategoriId, { tmdbId, tur, filmBasligi, filmYili, posterUrl, kisiAdi, kisiTmdbId, kisiFotoUrl, sira }) {
  const ref = await addDoc(collection(db, 'oscarAdaylari'), {
    sezonId,
    kategoriId,
    tmdbId: tmdbId ?? null,
    tur: tur || 'film',
    filmBasligi,
    filmYili: filmYili || '',
    posterUrl: posterUrl || '',
    kisiAdi: kisiAdi || '',
    kisiTmdbId: kisiTmdbId ?? null,
    kisiFotoUrl: kisiFotoUrl || '',
    sira: sira ?? 0,
  })
  return { id: ref.id }
}

// Listeyi Güncelle: kalan adayın sırası/etiketi (ör. senarist, şarkı adı, ülke) güncellenir.
export async function adayGuncelle(adayId, alanlar) {
  await updateDoc(doc(db, 'oscarAdaylari', adayId), alanlar)
}

export async function adaySil(adayId) {
  await deleteDoc(doc(db, 'oscarAdaylari', adayId))
}

// Bir sezonun TÜM adaylarını tek seferde getirir (kategoriId'ye göre gruplamayı
// çağıran taraf yapar) — 23 kategori için 23 ayrı sorgu atmamak için.
export async function adaylarGetir(sezonId) {
  const q = query(collection(db, 'oscarAdaylari'), where('sezonId', '==', sezonId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// Topluluk genelinde izleme ilerlemesi: bu sezonun adayı olan filmlerden kaçının
// en az bir kişi tarafından puanlandığını (=izlendiğini) sayar. "İzlendi" için ayrı
// bir durum alanı yok — eserPuanlari'na puan girilmiş olması izlenmiş olmanın kanıtı.
// Topluluk genelinde izleme ilerlemesi: bu sezonun adayı olan filmlerden kaçının
// en az bir kişi tarafından puanlandığını (=izlendiğini) sayar. "İzlendi" için ayrı
// bir durum alanı yok — eserPuanlari'na puan girilmiş olması izlenmiş olmanın kanıtı.
//
// ÖNEMLİ: eserPuanlari'nın TAMAMINI (tur=='sinema') çekmek yerine sadece bu
// sezonun adayı olan tmdbId'leri sorguluyoruz. Firestore'un `in` operatörü en
// fazla 30 değer aldığı için 30'arlık gruplar hâlinde soruyoruz. Bu, koleksiyon
// büyüdükçe (ör. toplu Letterboxd puan içe aktarımından sonra binlerce kayıt
// olduğunda) her sayfa açılışında TÜM koleksiyonu okumayı — ve Firestore
// kotasını gereksiz yere tüketmeyi — önlüyor.
// --- Faz 2: Tahmin / Anket sistemi ---------------------------------------
// Puanlama tamamen elle yapılacağı için (bkz. Faz 3) burada karmaşık bir
// ağırlıklandırma yok — sadece "kim hangi kategoride kimi tahmin etti" kaydı.
// Kilitleme otomatik bir tarihe göre DEĞİL, elle (bir buton ile) yapılıyor —
// tören gecikebilir/öne alınabilir, bunu tarihe bağlamak kırılgan olurdu.

export async function sezonuKilitle(sezonId, kilitli) {
  await updateDoc(doc(db, 'oscarSezonlari', sezonId), { kilitli })
  sezonlariTemizle()
}

// Sezon oluşturulduktan SONRA ad/tarih düzeltmek için — önceden bu hiç
// mümkün değildi, bir yazım/tarih hatası olduğunda tüm kategorileri/
// adayları kaybetmeden düzeltecek bir yol yoktu.
export async function sezonDuzenle(sezonId, { ad, torenTarihi }) {
  await updateDoc(doc(db, 'oscarSezonlari', sezonId), { ad, torenTarihi })
  sezonlariTemizle()
}

// Doküman ID'si kasıtlı olarak `${kategoriId}_${uid}` — bir kullanıcı bir
// kategoride sadece bir tahmine sahip olabilir, değiştirdiğinde üzerine yazılır.
export async function tahminVer(sezonId, kategoriId, kullanici, profil, adayId) {
  await setDoc(
    doc(db, 'oscarTahminleri', `${kategoriId}_${kullanici.uid}`),
    {
      sezonId,
      kategoriId,
      kullaniciId: kullanici.uid,
      kullaniciAdi: gorunenAdGetir(profil, kullanici.displayName),
      adayId,
      tarih: serverTimestamp(),
    },
    { merge: true }
  )
}

export async function tahminleriGetir(sezonId) {
  const q = query(collection(db, 'oscarTahminleri'), where('sezonId', '==', sezonId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// --- Faz 3: Sonuç girişi + otomatik skor tablosu + rozet -----------------
// Arşiv kasıtlı olarak sade: bir sezon bitince sadece kazanan (Kahin) kalıcı
// olarak tutulur, kategori bazlı ayrıntılar arşive taşınmaz — "sadece rozet".

export async function sonucGir(kategoriId, kazananAdayId) {
  await updateDoc(doc(db, 'oscarKategorileri', kategoriId), { kazananAdayId })
}

export async function sonucuTemizle(kategoriId) {
  await updateDoc(doc(db, 'oscarKategorileri', kategoriId), { kazananAdayId: null })
}

// Saf fonksiyon — Firestore'a gitmez, elde var olan kategoriler+tahminlerden
// hesaplar. Sadece sonuçlanmış (kazananAdayId'si olan) kategoriler sayılır.
export function skorTablosuHesapla(kategoriler, tahminler) {
  const sonuclananKategoriler = kategoriler.filter((k) => k.kazananAdayId)
  const kullanicilar = {} // uid -> { kullaniciAdi, dogru, toplam }

  tahminler.forEach((t) => {
    if (!kullanicilar[t.kullaniciId]) {
      kullanicilar[t.kullaniciId] = { kullaniciId: t.kullaniciId, kullaniciAdi: t.kullaniciAdi, dogru: 0, toplam: 0 }
    }
    const kategori = sonuclananKategoriler.find((k) => k.id === t.kategoriId)
    if (!kategori) return // henüz sonuçlanmamış kategori, sayıma dahil değil
    kullanicilar[t.kullaniciId].toplam += 1
    if (t.adayId === kategori.kazananAdayId) kullanicilar[t.kullaniciId].dogru += 1
  })

  return Object.values(kullanicilar).sort((a, b) => b.dogru - a.dogru || b.toplam - a.toplam)
}

export async function sezonuBitir(sezonId, kahinUid, kahinAdi) {
  await updateDoc(doc(db, 'oscarSezonlari', sezonId), { bittiMi: true, kahinUid, kahinAdi })
  sezonlariTemizle()
}

export async function tumSezonlariGetir(torenTuru = 'oscar') {
  const tum = await sezonlariOku()
  return tum.filter((s) => (s.torenTuru || 'oscar') === torenTuru)
}

// Profildeki rozet gösterimi için: bu kullanıcının Kahin ilan edildiği sezonlar.
export async function kahinOlduguSezonlariGetir(uid) {
  const q = query(collection(db, 'oscarSezonlari'), where('kahinUid', '==', uid))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// Topluluklar sayfasındaki "🏆 Oscar Yolculuğu Filmleri" bölümü için: aktif
// sezonun TÜM adaylarından (hangi kategoride olursa olsun — En İyi Film kadar
// En İyi Oyuncu/Yönetmen gibi kişi-bazlı kategoriler de) benzersiz film
// listesini çıkarır. Oyunculuk/yönetmenlik kategorilerindeki her adayın da
// hangi filmle ilişkili olduğu (tmdbId) kayıtlı olduğu için aynı mantık hepsi
// için çalışıyor. Aynı film birden fazla kategoride aday olabildiği için
// tmdbId'ye göre tekilleştiriliyor. Aktif sezon yoksa boş liste döner.
export async function oduluYolculuguFilmleriGetir(torenTuru = 'oscar') {
  const sezon = await aktifSezonuGetir(torenTuru)
  if (!sezon) return { sezon: null, filmler: [] }
  const adaylar = await adaylarGetir(sezon.id)
  const benzersiz = new Map()
  adaylar
    .filter((a) => a.tmdbId && (a.tur || 'film') === 'film')
    .forEach((a) => {
      if (!benzersiz.has(a.tmdbId)) {
        benzersiz.set(a.tmdbId, { tmdbId: a.tmdbId, filmBasligi: a.filmBasligi, filmYili: a.filmYili, posterUrl: a.posterUrl })
      }
    })
  const filmler = [...benzersiz.values()].sort((a, b) => (a.filmBasligi || '').localeCompare(b.filmBasligi || '', 'tr'))
  return { sezon, filmler }
}

// Eser sayfasında "🏆 Oscar Adayı" rozeti için: bu film hangi sezon(lar)ın
// adayı — varsa hangi yıl(lar) gösterilecek.
// Eser sayfasında "🏆 Oscar Adaylıkları" bölümü için: bu film hangi sezon(lar)da
// hangi kategori(ler)de aday — hem doğrudan film adaylıkları (En İyi Film gibi)
// hem de bu filmle bağlantılı KİŞİ adaylıkları (En İyi Yönetmen/Oyuncu gibi,
// artık tmdbId ile filme bağlı) TEK bir listede toplanıyor.
// tur: 'film' | 'dizi' — TMDB'de film ve dizi ID uzayları bağımsız, aynı
// sayı tamamen farklı bir yapıma ait olabilir. tur filtrelenmezse (örn.
// Emmy'nin çoğu adayı dizi iken) bir dizi sayfasında alakasız bir filmin
// adaylığı, ya da tam tersi, yanlışlıkla gösterilebilirdi. Client-side
// filtreleniyor (Firestore where'e taşımak eski, tur alanı olmayan
// kayıtları — hepsi film — sessizce kaybettirirdi).
export async function filmOscarBilgisiGetir(tmdbId, tur = 'film') {
  const q = query(collection(db, 'oscarAdaylari'), where('tmdbId', '==', tmdbId))
  const adaySnap = await getDocs(q)
  const adaylar = adaySnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => (a.tur || 'film') === tur)
  if (adaylar.length === 0) return []

  const sezonIdleri = [...new Set(adaylar.map((a) => a.sezonId))]
  const kategoriIdleri = [...new Set(adaylar.map((a) => a.kategoriId))]
  const [sezonSnaplari, kategoriSnaplari] = await Promise.all([
    Promise.all(sezonIdleri.map((id) => getDoc(doc(db, 'oscarSezonlari', id)))),
    Promise.all(kategoriIdleri.map((id) => getDoc(doc(db, 'oscarKategorileri', id)))),
  ])
  const sezonMap = new Map(sezonSnaplari.filter((s) => s.exists()).map((s) => [s.id, s.data()]))
  const kategoriMap = new Map(kategoriSnaplari.filter((k) => k.exists()).map((k) => [k.id, k.data()]))

  const sezonGruplari = new Map()
  adaylar.forEach((a) => {
    const kategori = kategoriMap.get(a.kategoriId)
    const sezon = sezonMap.get(a.sezonId)
    if (!kategori || !sezon) return
    if (!sezonGruplari.has(a.sezonId)) {
      sezonGruplari.set(a.sezonId, { sezonId: a.sezonId, sezonAdi: sezon.ad, yil: sezon.torenTarihi?.slice(0, 4) || '', kategoriler: [] })
    }
    sezonGruplari.get(a.sezonId).kategoriler.push({
      ad: kategori.ad,
      kazandiMi: kategori.kazananAdayId === a.id,
      kisiAdi: a.kisiAdi || '',
    })
  })

  return Array.from(sezonGruplari.values())
}
