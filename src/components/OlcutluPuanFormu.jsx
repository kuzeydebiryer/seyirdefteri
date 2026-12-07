import { useEffect, useMemo, useState } from 'react'
import YildizSecici from './YildizSecici.jsx'
import OlcutRadari from './OlcutRadari.jsx'
import { olcutleriKur, olcutOrtalamasi, oneCikanOlcutler, turProfilleri, TUR_PROFILLERI } from '../data/puanOlcutleri.js'
import { eserOlcutPuanla, eserPuaniGetir } from '../utils/eserPuani.js'

// 📊 Ölçütlü puan formu (mobil öncelikli). Film/dizi sayfasında ve İnceleme Defteri'nde kullanılır.
// Ölçütler filmin türüne göre kurulur (en çok 13); hepsi isteğe bağlı, boş = "uygulanmaz".
// Genel puan (yıldızlar) ayrı kalır; burada yalnızca gösterilir ve farkı yazılır.
// onKaydedildi({ olcutler, olcutOrtalamasi }) — defter, toplantı öncesi puanı ayrıca saklamak için kullanır.
const RENK_BEN = '#B8452F'

// v353: yukleyici/kaydedici verilirse (mühürlü zarf) eserPuanlari yerine onlar kullanılır.
export default function OlcutluPuanFormu({ tur, disId, turler, meta = {}, kullanici, genelPuan = null, ustBilgi, onKaydedildi, yukleyici, kaydedici, kaydetMetni = 'Ölçütleri kaydet' }) {
  const olcutler = useMemo(() => olcutleriKur(turler), [turler])
  const oneCikan = useMemo(() => oneCikanOlcutler(olcutler), [olcutler])
  const profilAdlari = turProfilleri(turler)
    .slice(0, 3)
    .map((p) => TUR_PROFILLERI[p].ad)
  const [degerler, setDegerler] = useState({})
  const [yorum, setYorum] = useState('')
  const [spoiler, setSpoiler] = useState(false)
  const [tumu, setTumu] = useState(false)
  const [yuklendi, setYuklendi] = useState(false)
  const [durum, setDurum] = useState('')
  const [degisti, setDegisti] = useState(false)

  useEffect(() => {
    if (!kullanici) return
    let iptal = false
    ;(yukleyici ? yukleyici() : eserPuaniGetir(tur, disId, kullanici.uid))
      .then((d) => {
        if (iptal || !d) return
        setDegerler(d.olcutler || {})
        setYorum(d.olcutYorum || '')
        setSpoiler(!!d.olcutSpoiler)
        if (d.olcutler && Object.keys(d.olcutler).length > 0) setTumu(true)
      })
      .catch(() => {})
      .finally(() => !iptal && setYuklendi(true))
    return () => {
      iptal = true
    }
  }, [tur, disId, kullanici])

  const ayarla = (key, v) => {
    setDegerler((d) => {
      const y = { ...d }
      if (v == null) delete y[key]
      else y[key] = v
      return y
    })
    setDegisti(true)
    setDurum('')
  }

  async function kaydet() {
    setDurum('kaydediliyor')
    try {
      const sonuc = kaydedici
        ? await kaydedici({ olcutler: degerler, yorum, spoiler })
        : await eserOlcutPuanla(tur, disId, kullanici.uid, { olcutler: degerler, yorum, spoiler, meta })
      setDurum('kaydedildi')
      setDegisti(false)
      onKaydedildi?.({ olcutler: degerler, olcutOrtalamasi: sonuc?.olcutOrtalamasi ?? olcutOrtalamasi(degerler) })
    } catch (e) {
      setDurum(`hata: ${e.message}`)
    }
  }

  const ortalama = olcutOrtalamasi(degerler)
  const gosterilen = tumu ? olcutler : olcutler.filter((o) => oneCikan.includes(o.key))
  const fark = genelPuan != null && ortalama != null ? genelPuan - ortalama : null

  if (!kullanici) return null
  return (
    <div className="rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
      {ustBilgi}
      {profilAdlari.length > 0 && (
        <p className="mb-2 text-[11px] text-kraft">
          Tür profili: <b className="text-murekkep">{profilAdlari.join(' + ')}</b> · {olcutler.length} ölçüt · hepsi isteğe bağlı
        </p>
      )}

      <ul className="divide-y divide-cizgi">
        {gosterilen.map((o) => (
          <li key={o.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-sm text-murekkep">{o.ad}</p>
              <p className="text-[11px] leading-snug text-kraft">{o.aciklama}</p>
            </div>
            <div className="flex items-center gap-2">
              <YildizSecici deger={degerler[o.key] ?? null} onSec={(v) => ayarla(o.key, v)} boyut="text-2xl" />
              <button
                type="button"
                onClick={() => ayarla(o.key, null)}
                className={`rounded-sm px-1.5 py-0.5 text-[10px] ring-1 ring-cizgi ${degerler[o.key] == null ? 'bg-kagit text-kraft' : 'text-kraft hover:text-muhur'}`}
                title="Bilmiyorum / uygulanmaz"
              >
                {degerler[o.key] == null ? '— boş' : '✕'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!tumu && (
        <button type="button" onClick={() => setTumu(true)} className="mt-1 text-xs text-deniz hover:underline">
          ▾ Tüm ölçütleri göster ({olcutler.length})
        </button>
      )}

      <div className="mt-3 space-y-2">
        <textarea
          value={yorum}
          onChange={(e) => {
            setYorum(e.target.value)
            setDegisti(true)
          }}
          rows={2}
          maxLength={1000}
          placeholder="Kısa yorum (isteğe bağlı)"
          className="w-full rounded-sm bg-kagit px-2 py-1.5 text-sm text-murekkep ring-1 ring-cizgi"
        />
        <label className="flex items-center gap-1.5 text-xs text-murekkep">
          <input
            type="checkbox"
            checked={spoiler}
            onChange={(e) => {
              setSpoiler(e.target.checked)
              setDegisti(true)
            }}
          />
          Yorumum sürprizi bozuyor (spoiler)
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={kaydet}
          disabled={!yuklendi || durum === 'kaydediliyor' || (!degisti && durum !== '')}
          className="rounded-sm bg-gise px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
        >
          {durum === 'kaydediliyor' ? 'Kaydediliyor…' : kaydetMetni}
        </button>
        {durum === 'kaydedildi' && !degisti && <span className="text-xs text-deniz">✓ Kaydedildi</span>}
        {durum.startsWith('hata') && <span className="text-xs text-muhur">{durum}</span>}
        {ortalama != null && (
          <span className="text-xs text-murekkep">
            Ölçüt ortalaman: <b>{ortalama.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}</b> ★
            {genelPuan != null && (
              <>
                {' '}
                · Genel puanın: <b>{genelPuan.toLocaleString('tr-TR')}</b> ★
                {fark != null && Math.abs(fark) >= 0.75 && (
                  <span className="text-kraft"> ({fark > 0 ? 'film parçalarından fazlası gibi' : 'parçaları bütünden güçlü gibi'})</span>
                )}
              </>
            )}
          </span>
        )}
      </div>

      {Object.keys(degerler).length >= 3 && (
        <div className="mt-3 flex justify-center">
          <OlcutRadari eksenler={olcutler.map((o) => o.key)} seriler={[{ ad: 'Benim profilim', degerler, renk: RENK_BEN }]} boyut={260} />
        </div>
      )}
    </div>
  )
}
