import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../firebase.js'
import { onbellekli, onbellegiTemizle, DAKIKA, SAAT } from './sureliOnbellek.js'
import { EN_FAZLA_RUH } from '../data/ruhHali.js'

// 🎭 ruhHaliEtiketleri/{tur}_{disId}_{uid}
//   { tur, disId, kullaniciId, ruhlar[≤3], tempo, odak, yuk, kimle[≤4], baslik, posterUrl, yil, zaman }
// Okuma maliyeti: film sayfası yalnızca o yapımın etiketlerini okur (30 dk önbellek). Arama sayfası tüm
// etiket belgelerini okur (kulüp küçük olduğu için birkaç yüz belge) ve 3 saat önbellekte tutar.
const id = (tur, disId, uid) => `${tur}_${Number(disId)}_${uid}`

export function yapimRuhHalleriniGetir(tur, disId) {
  return onbellekli('ruhHali', `${tur}_${disId}`, 30 * DAKIKA, async () => {
    const s = await getDocs(query(collection(db, 'ruhHaliEtiketleri'), where('tur', '==', tur), where('disId', '==', Number(disId))))
    return s.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

// v351: tüm etiketler yerine sunucudaki tek katalog belgesi okunur (ruhHaliKatalogu/tum → 1 okuma).
// Katalogdaki sayımlar, ruhHaliOzeti() aynı sonucu verecek şekilde "temsilî belgelere" açılır; böylece
// arama ve benzerlik kodu değişmeden çalışır. Katalog yoksa eski yönteme düşülür.
function katalogdanBelgeler(anahtar, e) {
  const [tur, disIdMetni] = anahtar.split('_')
  const n = e.n || 0
  const belgeler = Array.from({ length: n }, (_, i) => ({
    id: `${anahtar}_${i}`, tur, disId: Number(disIdMetni), baslik: e.b, posterUrl: e.p, yil: e.y, ruhlar: [], kimle: [], tempo: '', odak: '', yuk: '',
  }))
  const cokDagit = (alan, sayim) => Object.entries(sayim || {}).forEach(([k, c]) => { for (let i = 0; i < Math.min(c, n); i++) belgeler[i][alan].push(k) })
  const tekDagit = (alan, sayim) => {
    let i = 0
    Object.entries(sayim || {}).forEach(([k, c]) => { for (let j = 0; j < c && i < n; j++, i++) belgeler[i][alan] = k })
  }
  cokDagit('ruhlar', e.r)
  cokDagit('kimle', e.km)
  tekDagit('tempo', e.t)
  tekDagit('odak', e.o)
  tekDagit('yuk', e.k)
  return belgeler
}

export function tumRuhHalleriniGetir() {
  return onbellekli('ruhHali', 'tum', 3 * SAAT, async () => {
    try {
      const k = await getDoc(doc(db, 'ruhHaliKatalogu', 'tum'))
      if (k.exists()) return Object.entries(k.data().yapimlar || {}).flatMap(([a, e]) => katalogdanBelgeler(a, e))
    } catch {
      /* katalog yoksa eski yönteme düş */
    }
    const s = await getDocs(collection(db, 'ruhHaliEtiketleri'))
    return s.docs.map((d) => ({ id: d.id, ...d.data() }))
  })
}

export async function ruhHaliKaydet(tur, disId, uid, { ruhlar = [], tempo = '', odak = '', yuk = '', kimle = [] }, meta = {}) {
  onbellegiTemizle('ruhHali')
  const bos = !ruhlar.length && !tempo && !odak && !yuk && !kimle.length
  if (bos) return deleteDoc(doc(db, 'ruhHaliEtiketleri', id(tur, disId, uid)))
  await setDoc(doc(db, 'ruhHaliEtiketleri', id(tur, disId, uid)), {
    tur,
    disId: Number(disId),
    kullaniciId: uid,
    ruhlar: ruhlar.slice(0, EN_FAZLA_RUH),
    tempo: tempo || '',
    odak: odak || '',
    yuk: yuk || '',
    kimle: kimle.slice(0, 4),
    baslik: String(meta.baslik || '').slice(0, 200),
    posterUrl: String(meta.posterUrl || '').slice(0, 300),
    yil: String(meta.yil || '').slice(0, 4),
    zaman: serverTimestamp(),
  })
}
