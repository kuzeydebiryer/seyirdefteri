import { useEffect, useState } from 'react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { frenDurumunuGetir, freniAyarla } from '../utils/fren.js'
import SinemaIkon from '../components/SinemaIkon.jsx'

// 🛑 Okuma Freni yönetimi (yalnızca yönetici): bugünkü okuma, seviye, eşikler, son 3 hafta.
const SEVIYE_ADI = ['Normal', 'Sarı — önbellek 4×', 'Kırmızı — tasarruf modu']
const SEVIYE_RENK = ['bg-deniz', 'bg-gise', 'bg-muhur']

export default function OkumaFreni() {
  const { profil } = useAuth()
  const [d, setD] = useState(null)
  // v358.13: eşik kutuları metin olarak tutulur (sayı alanı boşalınca 0'a dönüp "040000" yapıyordu)
  const [esik, setEsik] = useState({ sari: '60000', kirmizi: '150000' })
  const [durum, setDurum] = useState('')
  const [esikDurum, setEsikDurum] = useState('')

  useEffect(() => {
    frenDurumunuGetir({ taze: true }).then((x) => {
      setD(x)
      if (x.esikler) setEsik({ sari: String(x.esikler.sari), kirmizi: String(x.esikler.kirmizi) })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (profil?.yonetici !== true) return <p className="text-sm text-kraft">Bu sayfa yalnızca yönetici içindir.</p>
  if (!d) return <p className="text-sm text-kraft">Yükleniyor…</p>

  const ayarla = async (veri, mesaj) => {
    setDurum('kaydediliyor')
    try {
      setD(await freniAyarla(veri))
      setDurum(mesaj)
    } catch (e) {
      setDurum(`Hata: ${e.message}`)
    }
  }
  const esikSayi = { sari: Number(esik.sari) || 0, kirmizi: Number(esik.kirmizi) || 0 }
  const otomatikSeviye = d.okuma > esikSayi.kirmizi ? 2 : d.okuma > esikSayi.sari ? 1 : 0
  const gunler = Object.entries(d.gecmis || {}).sort(([a], [b]) => a.localeCompare(b))
  const enCok = Math.max(esikSayi.kirmizi, ...gunler.map(([, v]) => v), 1)

  async function esikleriKaydet() {
    const { sari, kirmizi } = esikSayi
    if (sari < 10000 || kirmizi < 10000) return setEsikDurum('Eşikler en az 10.000 olmalı.')
    setEsikDurum('Kaydediliyor…')
    try {
      const yeni = await freniAyarla({ esikler: { sari: Math.min(sari, kirmizi), kirmizi: Math.max(sari, kirmizi) } })
      setD(yeni)
      if (yeni.esikler) setEsik({ sari: String(yeni.esikler.sari), kirmizi: String(yeni.esikler.kirmizi) })
      setEsikDurum('✓ Kaydedildi')
    } catch (e) {
      setEsikDurum(`Hata: ${e.message}`)
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep">
        <SinemaIkon ad="kilit" className="h-7 w-7 text-gise" /> Okuma Freni
      </h1>
      <p className="mt-1 text-sm text-kraft">
        Saatte bir Firestore'un bugünkü okuma sayısı ölçülür. Eşik aşılınca site önbelleği uzatır (sarı) ya da ağır bölümleri geçici gizler (kırmızı). Gece
        yarısı sayaç sıfırlanınca fren kalkar. Günlük ilk 50.000 okuma ücretsizdir.
      </p>

      <div className="mt-4 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-baslik text-3xl text-murekkep">{Number(d.okuma || 0).toLocaleString('tr-TR')}</p>
          <span className={`rounded-full px-3 py-1 text-xs text-kagit ${SEVIYE_RENK[d.seviye]}`}>
            {SEVIYE_ADI[d.seviye]}
            {!d.otomatik && ' · elle'}
          </span>
        </div>
        <p className="text-[11px] text-kraft">bugünkü okuma ({d.gun || '—'}) · ölçüm saatte bir, birkaç dakika gecikmeli</p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {[0, 1, 2].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ayarla({ seviye: s, otomatik: false }, `Elle "${SEVIYE_ADI[s]}" yapıldı (bugün geçerli).`)}
              className={`rounded-sm px-3 py-1 text-xs ring-1 ${d.seviye === s && !d.otomatik ? `${SEVIYE_RENK[s]} text-kagit ring-transparent` : 'bg-kagit text-murekkep ring-cizgi'}`}
            >
              {['Normal', 'Sarı', 'Kırmızı'][s]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => ayarla({ seviye: otomatikSeviye, otomatik: true }, 'Otomatik moda dönüldü.')}
            className={`rounded-sm px-3 py-1 text-xs ring-1 ${d.otomatik ? 'bg-deniz text-kagit ring-transparent' : 'bg-kagit text-murekkep ring-cizgi'}`}
          >
            Otomatik
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
        <p className="text-sm text-murekkep">Eşikler (günlük okuma)</p>
        <div className="mt-2 flex flex-wrap items-end gap-3 text-xs">
          {[
            ['sari', 'Sarı'],
            ['kirmizi', 'Kırmızı'],
          ].map(([k, ad]) => (
            <label key={k} className="text-kraft">
              {ad}
              <input
                type="text"
                inputMode="numeric"
                value={esik[k]}
                onChange={(e) => {
                  setEsikDurum('')
                  setEsik((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '') }))
                }}
                className="ml-1 w-28 rounded-sm bg-kagit px-2 py-1 text-murekkep ring-1 ring-cizgi"
              />
            </label>
          ))}
          <button
            type="button"
            onClick={esikleriKaydet}
            className="rounded-sm bg-gise px-3 py-1 text-kagit"
          >
            Kaydet
          </button>
          {esikDurum && <span className={esikDurum.startsWith('Hata') ? 'text-muhur' : 'text-deniz'}>{esikDurum}</span>}
        </div>
        <p className="mt-1 text-[11px] text-kraft">
          Fikir: 50.000'in üstü ücretli. Sarı ~60.000 erken uyarı, kırmızı ~150.000 (≈ günlük 3 ₺) acil durum.
        </p>
      </div>

      {gunler.length > 0 && (
        <div className="mt-4 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
          <p className="mb-2 text-sm text-murekkep">Son günler</p>
          <ul className="space-y-1">
            {gunler.map(([g, v]) => (
              <li key={g} className="flex items-center gap-2 text-[11px]">
                <span className="w-20 shrink-0 text-kraft">{g.slice(5)}</span>
                <div className="relative h-2 flex-1 rounded-full bg-cizgi/50">
                  <div className={`h-full rounded-full ${v > esikSayi.kirmizi ? 'bg-muhur' : v > esikSayi.sari ? 'bg-gise' : 'bg-deniz'}`} style={{ width: `${(v / enCok) * 100}%` }} />
                  <span className="absolute inset-y-0 w-px bg-murekkep/40" style={{ left: `${(50000 / enCok) * 100}%` }} title="Ücretsiz sınır" />
                </div>
                <span className="w-16 shrink-0 text-right text-murekkep">{v.toLocaleString('tr-TR')}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[10px] text-kraft">İnce dikey çizgi: günlük 50.000 ücretsiz sınır.</p>
        </div>
      )}
      <div className="mt-4 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
        <p className="text-sm text-murekkep">Hazır özetler</p>
        <p className="mt-0.5 text-[11px] text-kraft">
          Profil afiş duvarı, Sinematek/Birlikte İzle/Raf Seçkisi'ndeki izleme bilgisi, kulüp puanları ve ruh hâli araması binlerce belge yerine
          hazır özet belgelerinden okunur. Özetler kendiliğinden güncellenir ve her Pazar baştan kurulur. İlk kurulumda (ya da bir şey eksik görünürse) bir kez bas.
        </p>
        <button
          type="button"
          onClick={async () => {
            setDurum('Özetler kuruluyor… (1–2 dk)')
            try {
              const { data } = await httpsCallable(functions, 'izlemeOzetleriniKur', { timeout: 540000 })()
              setDurum(`✓ ${data.kullanici} üyenin özeti, ${data.etkinlik ?? 0} etkinlik ve ${data.ruhYapim ?? 0} ruh hâli kaydı kuruldu (${data.okunan.toLocaleString('tr-TR')} kayıt bir kerelik okundu).`)
            } catch (e) {
              setDurum(`Hata: ${e.message}`)
            }
          }}
          className="mt-2 rounded-sm bg-gise px-3 py-1 text-xs text-kagit"
        >
          Özetleri şimdi kur
        </button>
      </div>
      {durum && durum !== 'kaydediliyor' && <p className="mt-3 text-xs text-murekkep">{durum}</p>}
    </div>
  )
}
