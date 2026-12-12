import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { kapakUrl, satiriCoz, yazarlar, yeniCikanaEkle } from '../utils/yeniCikanKitaplar.js'
import { kitapMetniAyikla } from '../utils/kitapMetniAyikla.js'

// ⚡ Pratik ekleme (v358.2): yayınevinin duyuru metnini, bülteni ya da bir kitapçının
// "yeni çıkanlar" sayfasını OLDUĞU GİBİ yapıştır →
//   1) Ayıkla: fiyat/sepet/puan gibi gürültü atılır, ISBN'ler ve "Başlık - Yazar"
//      satırları çıkarılır (kutuda düzeltilebilir),
//   2) Eşleştir: her satır Google Books'ta bulunur,
//   3) İşaretlileri ekle.
// (v358'deki "yayınevlerinden öneriler" kaldırıldı: Google Books Türkçe yayınevi
//  aramasında hiç sonuç döndürmüyor.)
export default function YeniCikanKitapEkleme({ mevcutIdler, onEklendi }) {
  const { kullanici } = useAuth()
  const [metin, setMetin] = useState('')
  const [ayiklandi, setAyiklandi] = useState(false)
  const [satirlar, setSatirlar] = useState(null) // [{satir, adaylar, secim, isaretli}]
  const [calisiyor, setCalisiyor] = useState(false)
  const [mesaj, setMesaj] = useState('')

  if (!kullanici) return null

  function ayikla() {
    const sonuc = kitapMetniAyikla(metin)
    setMetin(sonuc.join('\n'))
    setAyiklandi(true)
    setMesaj(sonuc.length ? `${sonuc.length} kitap ayıklandı. Kutuda düzeltebilir, sonra Eşleştir'e basabilirsin.` : 'Metinde kitap bulunamadı.')
  }

  async function eslestir() {
    const parcalar = metin.split('\n').map((s) => s.trim()).filter((s) => s.length > 1).slice(0, 40)
    if (!parcalar.length) return
    setCalisiyor(true)
    setMesaj('')
    const sonuc = []
    const gorulen = new Set()
    for (const p of parcalar) {
      try {
        const { satir, adaylar } = await satiriCoz(p)
        // Aynı kitap hem ISBN'iyle hem adıyla geldiyse bir kez göster
        const ilk = adaylar[0]
        if (ilk && gorulen.has(ilk.id)) continue
        if (ilk) gorulen.add(ilk.id)
        sonuc.push({ satir, adaylar, secim: 0, isaretli: adaylar.length > 0 && !mevcutIdler?.has(ilk?.id) })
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
    setAyiklandi(false)
    setMesaj(`${n} kitap eklendi.`)
    onEklendi?.()
  }

  return (
    <details className="mb-6 rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
      <summary className="cursor-pointer list-none px-4 py-3 font-govde text-sm text-murekkep [&::-webkit-details-marker]:hidden">
        ⚡ Pratik ekleme <span className="text-xs text-kraft">— duyuru metnini ya da “yeni çıkanlar” sayfasını yapıştır</span>
      </summary>
      <div className="space-y-3 px-4 pb-4">
        {!satirlar && (
          <>
            <p className="text-[11px] text-kraft">
              Yayınevinin duyurusunu, bülteni ya da bir kitapçının “yeni çıkanlar” sayfasını olduğu gibi kopyalayıp yapıştır. Fiyat, “Sepete Ekle”, puan gibi
              satırları <b>Ayıkla</b> temizler; ISBN'ler ve “Başlık - Yazar” satırları kalır.
            </p>
            <textarea
              value={metin}
              onChange={(e) => {
                setMetin(e.target.value)
                setAyiklandi(false)
              }}
              rows={8}
              placeholder={'Buraya yapıştır…\n\nÖrnek temiz biçim (her satıra bir kitap):\n9789750861234\nKürk Mantolu Madonna - Sabahattin Ali'}
              className="w-full rounded-sm bg-kagit px-3 py-2 text-sm text-murekkep ring-1 ring-cizgi"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={ayikla}
                disabled={!metin.trim()}
                className={`rounded-sm px-4 py-1.5 font-govde text-xs disabled:opacity-40 ${ayiklandi ? 'bg-kagit text-kraft ring-1 ring-cizgi' : 'bg-deniz text-kagit'}`}
              >
                1 · Ayıkla
              </button>
              <button
                type="button"
                onClick={eslestir}
                disabled={calisiyor || !metin.trim()}
                className={`rounded-sm px-4 py-1.5 font-govde text-xs disabled:opacity-40 ${ayiklandi ? 'bg-deniz text-kagit' : 'bg-kagit text-kraft ring-1 ring-cizgi'}`}
              >
                {calisiyor ? 'Eşleştiriliyor…' : '2 · Eşleştir'}
              </button>
            </div>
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
                        <p className="text-xs text-muhur">Bulunamadı — “+ Kitap Ekle” ile tek tek dene</p>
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
                Geri dön
              </button>
            </div>
          </>
        )}

        {mesaj && <p className="text-xs text-deniz">{mesaj}</p>}
      </div>
    </details>
  )
}
