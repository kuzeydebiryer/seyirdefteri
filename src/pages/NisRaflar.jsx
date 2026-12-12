import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import RafGorunumu from '../components/RafGorunumu.jsx'
import RafDuzenleyici from '../components/RafDuzenleyici.jsx'
import { NIS_EN_AZ, NIS_EN_COK, nisRafGuncelle, nisRafOlustur, nisRafSil, nisRaflarOnbelleginiTemizle, tumNisRaflariGetir } from '../utils/nisRaflar.js'
import { izlediklerimiGetir, uyeOldugumKulupler } from '../utils/izlenenler.js'
import { izlenecekEkle } from '../utils/izlenecek.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import SinemaIkon from '../components/SinemaIkon.jsx'

// 🗂️ Niş Raflar (v356): /raflar = tüm raflar, /raflar/:id = tek raf (notlarıyla).
// Aylık Raf Seçkisi'nden farkı: sınır yok, 3–10 eser (v358.5'ten beri kitap da), istenen zaman.
export default function NisRaflar() {
  const { id } = useParams()
  const git = useNavigate()
  const { kullanici, profil } = useAuth()
  const [raflar, setRaflar] = useState(null)
  const [kuluplerim, setKuluplerim] = useState(null)
  const [izlenenler, setIzlenenler] = useState(new Set())
  const [duzenlenen, setDuzenlenen] = useState(null) // raf id | 'yeni' | null
  const [eklenenler, setEklenenler] = useState({})
  const [kimin, setKimin] = useState('hepsi') // hepsi | benim | uid
  const [yenile, setYenile] = useState(0)
  const yonetici = profil?.yonetici === true

  useEffect(() => {
    tumNisRaflariGetir().then(setRaflar).catch(() => setRaflar([]))
  }, [yenile])
  useEffect(() => {
    if (!kullanici) return
    uyeOldugumKulupler(kullanici.uid).then(setKuluplerim).catch(() => setKuluplerim([]))
    Promise.all([izlediklerimiGetir(kullanici.uid, 'sinema'), izlediklerimiGetir(kullanici.uid, 'dizi'), izlediklerimiGetir(kullanici.uid, 'kitap')]).then(([a, b, c]) =>
      setIzlenenler(new Set([...a.map((x) => `sinema_${x}`), ...b.map((x) => `dizi_${x}`), ...c.map((x) => `kitap_${x}`)]))
    )
  }, [kullanici])

  if (!kullanici) return null
  const uyeyim = (kuluplerim || []).length > 0

  const ekleButonu = (secenId) => (f) => {
    const k = `${f.tur}_${f.tmdbId}`
    if (secenId === kullanici.uid || izlenenler.has(k)) return null
    return (
      <button
        type="button"
        disabled={eklenenler[k]}
        onClick={async () => {
          await izlenecekEkle(kullanici, {
            tur: f.tur,
            disId: f.tur === 'kitap' ? String(f.tmdbId) : Number(f.tmdbId),
            baslik: f.baslik,
            alt: f.tur === 'kitap' ? f.yazar || '' : f.yil,
            posterUrl: f.posterUrl,
          })
          setEklenenler((e) => ({ ...e, [k]: true }))
        }}
        className="mt-1 block text-[11px] text-deniz hover:underline disabled:text-kraft disabled:no-underline"
      >
        {f.tur === 'kitap'
          ? eklenenler[k]
            ? '✓ Okuyacaklarına eklendi'
            : '＋ Okuyacaklarıma ekle'
          : eklenenler[k]
            ? '✓ İzleyeceklerine eklendi'
            : '＋ İzleyeceklerime ekle'}
      </button>
    )
  }

  async function kaydet(veri) {
    if (duzenlenen === 'yeni') {
      const ben = { uid: kullanici.uid, ad: gorunenAdGetir(profil, kullanici.displayName || 'Üye'), avatarUrl: profil?.avatarUrl || '' }
      const yeniId = await nisRafOlustur(ben, (kuluplerim.find((k) => k.tur === 'Sinema') || kuluplerim[0]).id, veri)
      setDuzenlenen(null)
      setYenile((n) => n + 1)
      git(`/raflar/${yeniId}`)
      return
    }
    await nisRafGuncelle(duzenlenen, veri)
    setDuzenlenen(null)
    setYenile((n) => n + 1)
  }

  const duzenleyici = (raf) => (
    <RafDuzenleyici
      secki={raf}
      onKaydet={kaydet}
      onVazgec={() => setDuzenlenen(null)}
      enAz={NIS_EN_AZ}
      enCok={NIS_EN_COK}
      baslikZorunlu
      kitapDestegi
      aciklama={`Bir tema seç, ${NIS_EN_AZ}–${NIS_EN_COK} eser ekle (film, dizi ya da kitap); istersen her birine kısa bir not yaz.`}
      baslikIpucu="Rafın teması (ör. “Trenlerde geçen filmler”, “İstanbul'u anlatan romanlar”)"
    />
  )

  const sahipButonlari = (raf) =>
    (raf.secenId === kullanici.uid || yonetici) && (
      <div className="ml-auto flex shrink-0 gap-3 text-xs">
        {raf.secenId === kullanici.uid && (
          <button type="button" onClick={() => setDuzenlenen(raf.id)} className="text-deniz hover:underline">
            <SinemaIkon ad="kalem" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Düzenle
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm('Bu raf silinsin mi?')) return
            await nisRafSil(raf.id)
            setYenile((n) => n + 1)
            if (id) git('/raflar')
          }}
          className="text-kraft hover:text-muhur"
        >
          Sil
        </button>
      </div>
    )

  // ---- Tek raf ----
  if (id) {
    const raf = raflar?.find((r) => r.id === id)
    return (
      <div className="mx-auto max-w-4xl">
        <Link to="/raflar" className="text-xs text-kraft hover:text-deniz">← Tüm raflar</Link>
        {raflar === null ? (
          <p className="mt-3 text-sm text-kraft">Yükleniyor…</p>
        ) : !raf ? (
          <p className="mt-3 text-sm text-kraft">Bu raf bulunamadı (silinmiş olabilir).</p>
        ) : (
          <section className="mt-3 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
            {duzenlenen === raf.id ? (
              duzenleyici(raf)
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <Avatar raf={raf} />
                  <div className="min-w-0">
                    <h1 className="font-baslik text-2xl text-murekkep">{raf.baslik}</h1>
                    <p className="text-xs text-kraft">
                      Kuran:{' '}
                      <Link to={`/profil/${raf.secenId}`} className="text-deniz hover:underline">
                        {raf.secenId === kullanici.uid ? 'Sen' : raf.secenAdi}
                      </Link>
                      {' · '}
                      {raf.filmler?.length} eser
                    </p>
                  </div>
                  {sahipButonlari(raf)}
                </div>
                {raf.giris && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-murekkep">{raf.giris}</p>}
                <div className="mt-4">
                  <RafGorunumu filmler={raf.filmler || []} izlenenler={izlenenler} ekleBileseni={ekleButonu(raf.secenId)} />
                </div>
              </>
            )}
          </section>
        )}
      </div>
    )
  }

  // ---- Tüm raflar ----
  const kuranlar = [...new Map((raflar || []).map((r) => [r.secenId, r.secenAdi])).entries()].filter(([uid]) => uid !== kullanici.uid)
  const gorunen = (raflar || []).filter((r) => kimin === 'hepsi' || (kimin === 'benim' ? r.secenId === kullanici.uid : r.secenId === kimin))

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="raf" className="h-7 w-7 text-gise" /> Raflar</h1>
      <p className="mt-1 text-sm text-kraft">
        Niş, tematik raflar: herkes istediği zaman, istediği kadar kurar. Aylık seçki için{' '}
        <Link to="/raf-seckisi" className="text-deniz hover:underline">Raf Seçkisi</Link>.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {[['hepsi', 'Hepsi'], ['benim', 'Benim raflarım'], ...kuranlar].map(([k, ad]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKimin(k)}
            className={`rounded-full px-3 py-1 text-xs ring-1 ${kimin === k ? 'bg-murekkep text-kagit ring-murekkep' : 'bg-kagitKoyu text-kraft ring-cizgi'}`}
          >
            {ad}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            nisRaflarOnbelleginiTemizle()
            setRaflar(null)
            setYenile((n) => n + 1)
          }}
          title="Listeyi yenile"
          className="rounded-full bg-kagitKoyu px-2.5 py-1 text-xs text-kraft ring-1 ring-cizgi hover:text-deniz"
        >
          ↻
        </button>
        {uyeyim && duzenlenen !== 'yeni' && (
          <button type="button" onClick={() => setDuzenlenen('yeni')} className="ml-auto rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit">
            ＋ Yeni raf
          </button>
        )}
      </div>
      {kuluplerim && !uyeyim && <p className="mt-1 text-[11px] text-kraft">Raf kurmak için bir topluluğa üye olmalısın.</p>}

      {duzenlenen === 'yeni' && <section className="mt-3 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">{duzenleyici({})}</section>}

      {raflar === null ? (
        <p className="mt-4 text-sm text-kraft">Yükleniyor…</p>
      ) : gorunen.length === 0 ? (
        <p className="mt-4 text-sm text-kraft">Henüz raf yok.{uyeyim && ' İlk niş rafı sen kur!'}</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {gorunen.map((r) => (
            <div key={r.id} className="min-w-0 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
              <Link to={`/raflar/${r.id}`} className="mb-2 block font-baslik text-base text-murekkep hover:text-deniz">
                <span className="line-clamp-1">{r.baslik}</span>
                <span className="text-xs text-kraft">
                  {r.secenId === kullanici.uid ? 'Sen' : r.secenAdi} · {r.filmler?.length} eser
                </span>
              </Link>
              <RafGorunumu filmler={r.filmler || []} izlenenler={izlenenler} notlar={false} kucuk />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Avatar({ raf }) {
  return raf.secenAvatar ? (
    <img src={raf.secenAvatar} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-gise" />
  ) : (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-kagit font-baslik text-xl text-murekkep ring-2 ring-gise">
      {raf.secenAdi?.[0]}
    </span>
  )
}
