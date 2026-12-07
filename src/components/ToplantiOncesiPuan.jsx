import { useEffect, useState } from 'react'
import YildizSecici from './YildizSecici.jsx'
import OlcutluPuanFormu from './OlcutluPuanFormu.jsx'
import { eserPuanla, eserPuaniGetir } from '../utils/eserPuani.js'
import { muhurluMu, olcutTuruDurumuGetir, zarfimiGetir, zarfimiYayinla, zarfiMuhurle } from '../utils/olcutTuru.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import { useAuth } from '../context/AuthContext.jsx'

// 📊 İnceleme Defteri: "Toplantı öncesi puanım" — v353 MÜHÜRLÜ ZARF.
// Toplantıdan önce verilen genel yıldız ve ölçütlü puan yalnızca etkinliğe ait gizli kayda
// (onPuanlar) yazılır; film sayfasına, kulüp widget'ına, profile düşmez, kimse göremez.
// Toplantının sonundaki Ölçüt Turu'nda zarflar ölçüt ölçüt açılır; tur bitince (ya da tur hiç
// yapılmazsa etkinlikten 2 gün sonra) puan film sayfasına işlenir.
export default function ToplantiOncesiPuan({ etkinlik, kunye, kullanici }) {
  const { profil } = useAuth()
  const [turDurumu, setTurDurumu] = useState(null)
  const [zarf, setZarf] = useState(undefined)
  const [genel, setGenel] = useState(null)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [yayinlandi, setYayinlandi] = useState(false)
  const tur = etkinlik.eserTur || 'sinema'
  const turler = (kunye?.turler || []).join(', ')
  const meta = { baslik: etkinlik.eserBaslik, posterUrl: etkinlik.eserPosterUrl, yil: String(etkinlik.eserYil || ''), turler }
  const adim = gorunenAdGetir(profil, kullanici?.displayName)

  useEffect(() => {
    if (!kullanici || !etkinlik.eserTmdbId) return
    let iptal = false
    Promise.all([olcutTuruDurumuGetir(etkinlik.id), zarfimiGetir(etkinlik.id, kullanici.uid).catch(() => null)]).then(async ([t, z]) => {
      if (iptal) return
      setTurDurumu(t.durum)
      setZarf(z)
      if (muhurluMu(etkinlik, t.durum)) return setGenel(z?.yildiz ?? null)
      // Mühür kalktı: zarfım henüz film sayfama işlenmediyse şimdi işle (bir kez).
      if (z && !z.yayinlandi) {
        try {
          await zarfimiYayinla(etkinlik, kullanici.uid, z, meta)
          if (!iptal) setYayinlandi(true)
        } catch {
          /* bir dahaki açılışta yeniden denenir */
        }
      }
      const d = await eserPuaniGetir(tur, etkinlik.eserTmdbId, kullanici.uid).catch(() => null)
      if (!iptal) setGenel(d?.puan ?? null)
    })
    return () => {
      iptal = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kullanici, etkinlik.id, etkinlik.eserTmdbId, tur])

  if (!kullanici || !etkinlik.eserTmdbId) return null
  if (turDurumu === null || zarf === undefined) return <p className="text-sm text-kraft">Yükleniyor…</p>

  const muhurlu = muhurluMu(etkinlik, turDurumu)

  async function genelSec(v) {
    setKaydediliyor(true)
    try {
      if (muhurlu) {
        await zarfiMuhurle(etkinlik.id, kullanici.uid, adim, { yildiz: v })
        setZarf((z) => ({ ...(z || {}), yildiz: v }))
      } else {
        await eserPuanla(tur, etkinlik.eserTmdbId, v, kullanici, meta)
      }
      setGenel(v)
    } finally {
      setKaydediliyor(false)
    }
  }

  if (turDurumu === 'acik') {
    return (
      <div className="rounded-sm bg-kagitKoyu p-3 text-sm text-murekkep ring-1 ring-cizgi">
        ✉️ Ölçüt Turu şu an Sinema Odası’nda sürüyor; zarflar orada açılıyor. Puanlarını turda, ölçüt ölçüt güncelleyebilirsin.
      </div>
    )
  }

  return (
    <OlcutluPuanFormu
      key={muhurlu ? 'muhur' : 'acik'}
      tur={tur}
      disId={etkinlik.eserTmdbId}
      turler={turler}
      meta={meta}
      kullanici={kullanici}
      genelPuan={genel}
      kaydetMetni={muhurlu ? '✉️ Zarfı mühürle' : 'Ölçütleri kaydet'}
      yukleyici={muhurlu ? async () => (zarf ? { olcutler: zarf.olcutler || {}, olcutYorum: zarf.yorum || '', olcutSpoiler: !!zarf.spoiler } : null) : undefined}
      kaydedici={
        muhurlu
          ? async ({ olcutler, yorum, spoiler }) => {
              await zarfiMuhurle(etkinlik.id, kullanici.uid, adim, { olcutler, yorum, spoiler })
              setZarf((z) => ({ ...(z || {}), olcutler, yorum, spoiler }))
            }
          : undefined
      }
      ustBilgi={
        <div className="mb-3 border-b border-cizgi pb-3">
          {muhurlu ? (
            <div className="mb-2 rounded-sm bg-gise/10 px-2.5 py-2 text-[12px] leading-snug text-murekkep ring-1 ring-gise/30">
              <b>✉️ Mühürlü zarf.</b> Buraya verdiğin puanları toplantıya kadar <b>kimse göremez</b>; film sayfana da düşmez. Toplantının sonundaki{' '}
              <b>Ölçüt Turu</b>’nda zarflar ölçüt ölçüt birlikte açılır, her ölçütü konuşup istersen puanını değiştirirsin. Tur bitince puanların film
              sayfana işlenir.
              {zarf?.olcutler && Object.keys(zarf.olcutler).length > 0 && (
                <span className="mt-1 block text-deniz">✓ Zarfın mühürlü · {Object.keys(zarf.olcutler).length} ölçüt</span>
              )}
            </div>
          ) : (
            <p className="mb-2 text-[11px] text-kraft">
              {yayinlandi || zarf?.yayinlandi ? '✓ Zarfın açıldı ve puanların film sayfana işlendi. ' : ''}Buradaki değişiklikler artık doğrudan film sayfana yazılır.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-murekkep">Genel puanım</span>
            <YildizSecici deger={genel} onSec={genelSec} boyut="text-3xl" />
            {kaydediliyor && <span className="text-xs text-kraft">kaydediliyor…</span>}
          </div>
        </div>
      }
    />
  )
}
