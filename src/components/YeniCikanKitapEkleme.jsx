import { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { bookintonAdaylari, bookintondanEkle, kapakUrl, satiriCoz, yazarlar, yeniCikanaEkle } from '../utils/yeniCikanKitaplar.js'
import { kitapMetniAyikla } from '../utils/kitapMetniAyikla.js'

// ⚡ Pratik ekleme (v358.2): yayınevinin duyuru metnini, bülteni ya da bir kitapçının
// "yeni çıkanlar" sayfasını OLDUĞU GİBİ yapıştır →
//   1) Ayıkla: fiyat/sepet/puan gibi gürültü atılır, ISBN'ler ve "Başlık - Yazar"
//      satırları çıkarılır (kutuda düzeltilebilir),
//   2) Eşleştir: her satır Google Books'ta bulunur,
//   3) İşaretlileri ekle.
// (v358'deki "yayınevlerinden öneriler" kaldırıldı: Google Books Türkçe yayınevi
//  aramasında hiç sonuç döndürmüyor.)
const sadeBaslik = (m) => (m || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export default function YeniCikanKitapEkleme({ mevcutIdler, mevcutBasliklar, onEklendi }) {
  const { kullanici } = useAuth()
  const [metin, setMetin] = useState('')
  const [ayiklandi, setAyiklandi] = useState(false)
  const [satirlar, setSatirlar] = useState(null) // [{satir, adaylar, secim, isaretli}]
  const [calisiyor, setCalisiyor] = useState(false)
  const [mesaj, setMesaj] = useState('')
  const [sekme, setSekme] = useState('bookinton')
  const [bkListe, setBkListe] = useState(null) // [{...aday, isaretli, durum}]
  const [bkSayfa, setBkSayfa] = useState(0)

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

  const listedeMi = (b) => mevcutBasliklar?.has(sadeBaslik(b.baslik)) || mevcutIdler?.has(`tr_${b.isbn}`) || mevcutIdler?.has(`bk_${b.bookintonId}`)

  async function bookintonGetir(sayfa) {
    setCalisiyor(true)
    setMesaj(sayfa === 1 ? 'Bookinton taranıyor… (ilk seferde ~20 sn sürebilir)' : '')
    try {
      const gelen = await bookintonAdaylari(sayfa)
      const yeni = gelen.map((b) => ({ ...b, isaretli: !listedeMi(b), durum: listedeMi(b) ? 'var' : null }))
      setBkListe((onceki) => (sayfa === 1 || !onceki ? yeni : [...onceki, ...yeni.filter((y) => !onceki.some((o) => o.bookintonId === y.bookintonId))]))
      setBkSayfa(sayfa)
      setMesaj('')
    } catch (e) {
      setMesaj(`Bookinton'dan alınamadı: ${e.message}`)
    }
    setCalisiyor(false)
  }

  async function bookintonEkle() {
    setCalisiyor(true)
    let n = 0
    for (const b of bkListe.filter((x) => x.isaretli && !x.durum)) {
      setBkListe((l) => l.map((x) => (x.bookintonId === b.bookintonId ? { ...x, durum: 'ekleniyor' } : x)))
      try {
        await bookintondanEkle(b, kullanici)
        n++
        setBkListe((l) => l.map((x) => (x.bookintonId === b.bookintonId ? { ...x, durum: 'eklendi', isaretli: false } : x)))
      } catch (e) {
        console.error('bookinton ekleme:', b.baslik, e)
        setBkListe((l) => l.map((x) => (x.bookintonId === b.bookintonId ? { ...x, durum: 'hata' } : x)))
      }
    }
    setCalisiyor(false)
    setMesaj(`${n} kitap eklendi.`)
    onEklendi?.()
  }

  const sekmeSinifi = (k) =>
    `rounded-full px-3 py-1 text-xs ring-1 ${sekme === k ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagit text-kraft ring-cizgi'}`

  return (
    <details className="mb-6 rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
      <summary className="cursor-pointer list-none px-4 py-3 font-govde text-sm text-murekkep [&::-webkit-details-marker]:hidden">
        ⚡ Pratik ekleme <span className="text-xs text-kraft">— Bookinton'dan seç ya da duyuru metnini yapıştır</span>
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <div className="flex gap-2">
          <button type="button" className={sekmeSinifi('bookinton')} onClick={() => setSekme('bookinton')}>
            📚 Bookinton'dan
          </button>
          <button type="button" className={sekmeSinifi('metin')} onClick={() => setSekme('metin')}>
            📋 Metin yapıştır
          </button>
        </div>

        {sekme === 'bookinton' && (
          <>
            <p className="text-[11px] text-kraft">
              <a href="https://bookinton.com/kitap-kategori/yeni-cikanlar/" target="_blank" rel="noopener noreferrer" className="text-deniz underline">
                Bookinton · Yeni Çıkanlar
              </a>{' '}
              listesinden en yeni kitaplar; yazar, yayınevi ve ISBN kitabın künyesinden alınır. Listede olanlar işaretsiz gelir.
            </p>
            {!bkListe && (
              <button
                type="button"
                onClick={() => bookintonGetir(1)}
                disabled={calisiyor}
                className="rounded-sm bg-deniz px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
              >
                {calisiyor ? 'Getiriliyor…' : 'Son çıkanları getir'}
              </button>
            )}
            {bkListe && (
              <>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {bkListe.map((b) => (
                    <label key={b.bookintonId} className={`block cursor-pointer ${b.durum === 'var' || b.durum === 'eklendi' ? 'opacity-50' : ''}`}>
                      <div className="relative aspect-[2/3] overflow-hidden rounded-sm bg-kagit ring-1 ring-cizgi">
                        {b.kapak && <img src={b.kapak} alt="" className="h-full w-full object-cover" loading="lazy" />}
                        <input
                          type="checkbox"
                          checked={b.isaretli}
                          disabled={!!b.durum}
                          onChange={(e) => setBkListe((l) => l.map((x) => (x.bookintonId === b.bookintonId ? { ...x, isaretli: e.target.checked } : x)))}
                          className="absolute left-1 top-1 h-4 w-4"
                        />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-tight text-murekkep">{b.baslik}</p>
                      <p className="truncate text-[10px] text-kraft">{[b.yazar, b.yayinevi].filter(Boolean).join(' · ') || '—'}</p>
                      <p className="text-[10px] text-kraft">
                        {b.durum === 'var' ? '✓ Listede' : b.durum === 'eklendi' ? '✓ Eklendi' : b.durum === 'ekleniyor' ? 'Ekleniyor…' : b.durum === 'hata' ? '⚠ Eklenemedi' : b.baski || b.tarih}
                        {' · '}
                        <a href={b.link} target="_blank" rel="noopener noreferrer" className="text-deniz hover:underline" onClick={(e) => e.stopPropagation()}>
                          Bookinton ↗
                        </a>
                      </p>
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={bookintonEkle}
                    disabled={calisiyor || !bkListe.some((b) => b.isaretli && !b.durum)}
                    className="rounded-sm bg-muhur px-4 py-1.5 font-govde text-xs text-kagit disabled:opacity-40"
                  >
                    {calisiyor ? 'Çalışıyor…' : `İşaretlileri ekle (${bkListe.filter((b) => b.isaretli && !b.durum).length})`}
                  </button>
                  <button type="button" onClick={() => bookintonGetir(bkSayfa + 1)} disabled={calisiyor} className="text-xs text-deniz hover:underline disabled:opacity-40">
                    Daha eskileri getir
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {sekme === 'metin' && !satirlar && (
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

        {sekme === 'metin' && satirlar && (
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
