import { useEffect, useState } from 'react'
import YildizSecici from './YildizSecici.jsx'
import OlcutluPuanFormu from './OlcutluPuanFormu.jsx'
import { eserPuanla, eserPuaniGetir } from '../utils/eserPuani.js'
import { onPuanimiGetir, onPuanKaydet } from '../utils/sinemaOdasiCanli.js'

// 📊 İnceleme Defteri: "Toplantı öncesi puanım". Genel yıldız puanı film sayfasındaki puanla aynıdır;
// toplantı başlayana kadar verilen hâli ayrıca (onPuanlar) saklanır. Sinema Odası'ndaki puanlama
// töreninde bununla karşılaştırılır → "🔄 tartışma fikrimi değiştirdi".
export default function ToplantiOncesiPuan({ etkinlik, kunye, kullanici }) {
  const [genel, setGenel] = useState(null)
  const [onPuan, setOnPuan] = useState(null)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const basladi = etkinlik.tarih ? Date.now() >= new Date(etkinlik.tarih).getTime() : false
  const tur = etkinlik.eserTur || 'sinema'
  const turler = (kunye?.turler || []).join(', ')
  const meta = { baslik: etkinlik.eserBaslik, posterUrl: etkinlik.eserPosterUrl, yil: String(etkinlik.eserYil || ''), turler }

  useEffect(() => {
    if (!kullanici || !etkinlik.eserTmdbId) return
    eserPuaniGetir(tur, etkinlik.eserTmdbId, kullanici.uid)
      .then((d) => setGenel(d?.puan ?? null))
      .catch(() => {})
    onPuanimiGetir(etkinlik.id, kullanici.uid)
      .then(setOnPuan)
      .catch(() => {})
  }, [kullanici, etkinlik.id, etkinlik.eserTmdbId, tur])

  async function genelSec(v) {
    setKaydediliyor(true)
    try {
      await eserPuanla(tur, etkinlik.eserTmdbId, v, kullanici, meta)
      setGenel(v)
      if (!basladi) {
        await onPuanKaydet(etkinlik.id, kullanici.uid, { yildiz: v })
        setOnPuan((o) => ({ ...(o || {}), yildiz: v }))
      }
    } finally {
      setKaydediliyor(false)
    }
  }

  if (!kullanici || !etkinlik.eserTmdbId) return null
  return (
    <OlcutluPuanFormu
      tur={tur}
      disId={etkinlik.eserTmdbId}
      turler={turler}
      meta={meta}
      kullanici={kullanici}
      genelPuan={genel}
      onKaydedildi={({ olcutler }) => !basladi && onPuanKaydet(etkinlik.id, kullanici.uid, { olcutler }).catch(() => {})}
      ustBilgi={
        <div className="mb-3 border-b border-cizgi pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-murekkep">Genel puanım</span>
            <YildizSecici deger={genel} onSec={genelSec} boyut="text-3xl" />
            {kaydediliyor && <span className="text-xs text-kraft">kaydediliyor…</span>}
          </div>
          <p className="mt-1 text-[11px] text-kraft">
            {basladi
              ? onPuan?.yildiz != null
                ? `Toplantı başladı · toplantı öncesi puanın ${onPuan.yildiz.toLocaleString('tr-TR')} ★ olarak saklandı; törende bununla karşılaştırılacak.`
                : 'Toplantı başladı; toplantı öncesi puan kaydedilmemiş.'
              : 'Toplantıdan önce ver: Sinema Odası’ndaki puanlama töreninde, tartışmanın fikrini değiştirip değiştirmediği bununla karşılaştırılır. Bu puan film sayfandaki puanla aynıdır.'}
          </p>
        </div>
      }
    />
  )
}
