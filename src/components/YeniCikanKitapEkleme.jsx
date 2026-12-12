import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import {
  kapakUrl,
  satiriCoz,
  VARSAYILAN_YAYINEVLERI,
  yayineviOnerileri,
  yayinevleriniOku,
  yayinevleriniYaz,
  yazarlar,
  yeniCikanaEkle,
} from '../utils/yeniCikanKitaplar.js'

// ⚡ Pratik ekleme (v358): iki yol
//  1) Liste yapıştır — bir kitapçının/yayınevinin "yeni çıkanlar" sayfasından ya da
//     bültenden kopyalanan satırlar (ISBN, "Başlık - Yazar" veya sadece başlık).
//     Her satır Google Books'ta eşleştirilir, işaretlenenler tek tuşla eklenir.
//  2) Yayınevlerinden öneriler — takip edilen yayınevlerinin son 90 günde çıkan
//     kitapları; dokunarak tek tek eklenir.
export default function YeniCikanKitapEkleme({ mevcutIdler, onEklendi }) {
  const { kullanici } = useAuth()
  const [sekme, setSekme] = useState('liste')
  const [metin, setMetin] = useState('')
  const [satirlar, setSatirlar] = useState(null) // [{satir, adaylar, secim, isaretli}]
  const [calisiyor, setCalisiyor] = useState(false)
  const [oneriler, setOneriler] = useState(null)
  const [teshis, setTeshis] = useState(null)
  const [eklenenler, setEklenenler] = useState({})
  const [yayinevleri, setYayinevleri] = useState(yayinevleriniOku)
  const [listeDuzenle, setListeDuzenle] = useState(false)
  const [mesaj, setMesaj] = useState('')

  if (!kullanici) return null

  async function cozumle() {
    const parcalar = metin.split('\n').map((s) => s.trim()).filter((s) => s.length > 2).slice(0, 40)
    if (!parcalar.length) return
    setCalisiyor(true)
    setMesaj('')
    const sonuc = []
    for (const p of parcalar) {
      try {
        const { satir, adaylar } = await satiriCoz(p)
        sonuc.push({ satir, adaylar, secim: 0, isaretli: adaylar.length > 0 })
      } catch {
        sonuc.push({ satir: p, adaylar: [], secim: 0, isaretli: false })
      }
      setSatirlar([...sonuc])
    }
    setCalisiyor(false)
  }

  async function seciliEkle() {
    setCalisiyor(true)
    let n = 0
    for (const s of satirlar.filter((x) => x.isaretli && x.adaylar[x.secim])) {
      try {
        await yeniCikanaEkle(s.adaylar[s.secim], kullanici)
        n++
      } catch (e) {
        console.error('yeni çıkan ekleme:', s.satir, e)
      }
    }
    setCalisiyor(false)
    setSatirlar(null)
    setMetin('')
    setMesaj(`${n} kitap eklendi.`)
    onEklendi?.()
  }

  async function onerileriGetir() {
    setCalisiyor(true)
    setMesaj('')
    try {
      const { kitaplar, teshis: t } = await yayineviOnerileri(yayinevleri)
      setOneriler(kitaplar)
      setTeshis(t)
    } catch (e) {
      setMesaj(`Öneriler alınamadı: ${e.message}`)
    }
    setCalisiyor(false)
  }

  async function oneriEkle(item) {
    setEklenenler((e) => ({ ...e, [item.id]: 'ekleniyor' }))
    try {
      await yeniCikanaEkle(item, kullanici)
      setEklenenler((e) => ({ ...e, [item.id]: 'tamam' }))
      onEklendi?.()
    } catch (err) {
      setEklenenler((e) => ({ ...e, [item.id]: null }))
      window.alert(`Eklenemedi: ${err.message}`)
    }
  }

  const sekmeSinifi = (k) =>
    `rounded-full px-3 py-1 text-xs ring-1 ${sekme === k ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagit text-kraft ring-cizgi'}`

  return (
    <details className="mb-6 rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
      <summary className="cursor-pointer list-none px-4 py-3 font-govde text-sm text-murekkep [&::-webkit-details-marker]:hidden">
        ⚡ Pratik ekleme <span className="text-xs text-kraft">— liste yapıştır ya da yayınevlerinden seç</span>
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <div className="flex gap-2">
          <button type="button" className={sekmeSinifi('liste')} onClick={() => setSekme('liste')}>
            📋 Liste yapıştır
          </button>
          <button type="button" className={sekmeSinifi('oneri')} onClick={() => setSekme('oneri')}>
            🏛️ Yayınevlerinden öneriler
          </button>
        </div>

        {sekme === 'liste' && (
          <>
            {!satirlar && (
              <>
                <textarea
                  value={metin}
                  onChange={(e) => setMetin(e.target.value)}
                  rows={6}
                  placeholder={'Her satıra bir kitap (en fazla 40):\n9789750861234\nKürk Mantolu Madonna - Sabahattin Ali\nTutunamayanlar'}
                  className="w-full rounded-sm bg-kagit px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
                />
                <button
                  type="button"
                  onClick={cozumle}
                  disabled={calisiyor || !metin.trim()}
                  className="rounded-sm bg-deniz px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
                >
                  {calisiyor ? 'Eşleştiriliyor…' : 'Eşleştir'}
                </button>
              </>
            )}
            {satirlar && (
              <>
                <ul className="divide-y divide-cizgi rounded-sm bg-kagit ring-1 ring-cizgi">
                  {satirlar.map((s, i) => {
                    const aday = s.adaylar[s.secim]
                    const zatenVar = aday && mevcutIdler?.has(aday.id)
                    return (
                      <li key={i} className="flex items-center gap-3 p-2">
                        <input
                          type="checkbox"
                          checked={s.isaretli}
                          disabled={!aday}
                          onChange={(e) => setSatirlar((l) => l.map((x, j) => (j === i ? { ...x, isaretli: e.target.checked } : x)))}
                        />
                        <div className="h-14 w-10 shrink-0 overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
                          {aday && kapakUrl(aday) && <img src={kapakUrl(aday)} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] text-kraft">{s.satir}</p>
                          {aday ? (
                            <p className="truncate text-sm text-murekkep">
                              {aday.volumeInfo?.title} <span className="text-xs text-kraft">· {yazarlar(aday)} · {aday.volumeInfo?.publishedDate}</span>
                              {zatenVar && <span className="ml-1 text-[11px] text-muhur">(listede var)</span>}
                            </p>
                          ) : (
                            <p className="text-xs text-muhur">Bulunamadı — tek tek eklemeyi dene</p>
                          )}
                        </div>
                        {s.adaylar.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSatirlar((l) => l.map((x, j) => (j === i ? { ...x, secim: (x.secim + 1) % x.adaylar.length } : x)))}
                            className="shrink-0 text-[11px] text-deniz hover:underline"
                            title="Sıradaki eşleşme"
                          >
                            başka ({s.secim + 1}/{s.adaylar.length})
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={seciliEkle}
                    disabled={calisiyor || !satirlar.some((s) => s.isaretli)}
                    className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
                  >
                    {calisiyor ? 'Çalışıyor…' : `İşaretlileri ekle (${satirlar.filter((s) => s.isaretli).length})`}
                  </button>
                  <button type="button" onClick={() => setSatirlar(null)} className="text-xs text-kraft hover:text-muhur">
                    Vazgeç
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {sekme === 'oneri' && (
          <>
            <p className="text-[11px] text-kraft">
              {yayinevleri.length} yayınevinin son 90 günde çıkan kitapları (Google Books; tarama ~10 sn sürer). Türkçe yeni baskılarda kapsam sınırlı olabilir; bulamadıklarını liste yapıştırarak ekle.{' '}
              <button type="button" onClick={() => setListeDuzenle((a) => !a)} className="text-deniz underline">
                {listeDuzenle ? 'Kapat' : 'Yayınevi listesini düzenle'}
              </button>
            </p>
            {listeDuzenle && (
              <div className="space-y-2">
                <textarea
                  defaultValue={yayinevleri.join('\n')}
                  rows={6}
                  onBlur={(e) => {
                    const yeni = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)
                    setYayinevleri(yeni.length ? yeni : VARSAYILAN_YAYINEVLERI)
                    yayinevleriniYaz(yeni)
                  }}
                  className="w-full rounded-sm bg-kagit px-3 py-2 text-xs text-murekkep ring-1 ring-cizgi"
                />
                <p className="text-[10px] text-kraft">Her satıra bir yayınevi. Liste bu tarayıcıda saklanır.</p>
              </div>
            )}
            <button
              type="button"
              onClick={onerileriGetir}
              disabled={calisiyor}
              className="rounded-sm bg-deniz px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
            >
              {calisiyor ? 'Aranıyor…' : oneriler ? 'Yenile' : 'Önerileri getir'}
            </button>
            {oneriler && oneriler.length === 0 && <p className="text-xs text-kraft">Bu yayınevlerinde son 90 günde kayıt bulunamadı.</p>}
            {teshis && (
              <details open={oneriler?.length === 0} className="text-[11px] text-kraft">
                <summary className="cursor-pointer">Yayınevi başına sonuç (Google Books)</summary>
                <table className="mt-1 w-full">
                  <thead>
                    <tr className="text-left">
                      <th className="font-normal">Yayınevi</th>
                      <th className="font-normal">Google'dan gelen</th>
                      <th className="font-normal">Son 90 gün + kapaklı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teshis.map((t) => (
                      <tr key={t.yayinevi}>
                        <td>{t.yayinevi}</td>
                        <td>{t.hata ? <span className="text-muhur">hata: {t.hata}</span> : t.gelen}</td>
                        <td>{t.uygun}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
            {oneriler && oneriler.length > 0 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {oneriler.map((item) => {
                  const durum = eklenenler[item.id]
                  const zatenVar = mevcutIdler?.has(item.id)
                  return (
                    <div key={item.id} className={zatenVar || durum === 'tamam' ? 'opacity-50' : ''}>
                      <div className="aspect-[2/3] overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
                        <img src={kapakUrl(item)} alt="" className="h-full w-full object-cover" />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-tight text-murekkep">{item.volumeInfo?.title}</p>
                      <p className="truncate text-[10px] text-kraft">
                        {yazarlar(item)} · {item.volumeInfo?.publishedDate?.slice(0, 7)}
                      </p>
                      <button
                        type="button"
                        disabled={zatenVar || !!durum}
                        onClick={() => oneriEkle(item)}
                        className="mt-1 text-[11px] text-deniz hover:underline disabled:text-kraft disabled:no-underline"
                      >
                        {zatenVar || durum === 'tamam' ? '✓ Listede' : durum === 'ekleniyor' ? 'Ekleniyor…' : '＋ Ekle'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {mesaj && <p className="text-xs text-deniz">{mesaj}</p>}
      </div>
    </details>
  )
}
