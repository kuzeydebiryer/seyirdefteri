import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import RafGorunumu from '../components/RafGorunumu.jsx'
import RafDuzenleyici from '../components/RafDuzenleyici.jsx'
import { ayAdi, buAy, rafGuncelle, rafOlustur, rafSil, tumSeckileriGetir } from '../utils/rafSeckisi.js'
import { izlediklerimiGetir, uyeOldugumKulupler } from '../utils/izlenenler.js'
import { izlenecekEkle } from '../utils/izlenecek.js'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import SinemaIkon from '../components/SinemaIkon.jsx'

// 📚 Raf Seçkisi sayfası (v342): bir ayın tüm rafları (/raf-seckisi = bu ay, /raf-seckisi/2026-11 = o ay)
// + geçmiş aylar. Topluluk üyesi olan herkes her ay kendi rafını yayınlayabilir.
export default function RafSeckisi() {
  const { ay: parametreAy } = useParams()
  const ay = parametreAy || buAy()
  const { kullanici, profil } = useAuth()
  const [seckiler, setSeckiler] = useState(null)
  const [kuluplerim, setKuluplerim] = useState(null)
  const [izlenenler, setIzlenenler] = useState(new Set())
  const [duzenlenen, setDuzenlenen] = useState(null) // raf id | 'yeni' | null
  const [eklenenler, setEklenenler] = useState({})
  const [yenile, setYenile] = useState(0)
  const yonetici = profil?.yonetici === true

  useEffect(() => {
    tumSeckileriGetir().then(setSeckiler).catch(() => setSeckiler([]))
  }, [yenile])
  useEffect(() => {
    if (!kullanici) return
    uyeOldugumKulupler(kullanici.uid).then(setKuluplerim).catch(() => setKuluplerim([]))
    Promise.all([izlediklerimiGetir(kullanici.uid, 'sinema'), izlediklerimiGetir(kullanici.uid, 'dizi')]).then(([a, b]) =>
      setIzlenenler(new Set([...a.map((x) => `sinema_${x}`), ...b.map((x) => `dizi_${x}`)]))
    )
  }, [kullanici])

  if (!kullanici) return null
  const buAyinRaflari = (seckiler || []).filter((s) => s.ay === ay && (s.filmler?.length || s.secenId === kullanici.uid))
  const benimRafim = buAyinRaflari.find((s) => s.secenId === kullanici.uid)
  const uyeyim = (kuluplerim || []).length > 0
  const gecmisAylar = [...new Set((seckiler || []).filter((s) => s.ay !== ay && s.filmler?.length).map((s) => s.ay))]

  const ekleButonu = (secenId) => (f) => {
    const k = `${f.tur}_${f.tmdbId}`
    if (secenId === kullanici.uid || izlenenler.has(k)) return null
    return (
      <button
        type="button"
        disabled={eklenenler[k]}
        onClick={async () => {
          await izlenecekEkle(kullanici, { tur: f.tur, disId: Number(f.tmdbId), baslik: f.baslik, alt: f.yil, posterUrl: f.posterUrl })
          setEklenenler((e) => ({ ...e, [k]: true }))
        }}
        className="mt-1 block text-[11px] text-deniz hover:underline disabled:text-kraft disabled:no-underline"
      >
        {eklenenler[k] ? '✓ İzleyeceklerine eklendi' : '＋ İzleyeceklerime ekle'}
      </button>
    )
  }

  async function kaydet(veri) {
    if (duzenlenen === 'yeni') {
      const ben = { uid: kullanici.uid, ad: gorunenAdGetir(profil, kullanici.displayName || 'Üye'), avatarUrl: profil?.avatarUrl || '' }
      await rafOlustur(ay, ben, (kuluplerim.find((k) => k.tur === 'Sinema') || kuluplerim[0]).id, veri)
    } else {
      await rafGuncelle(duzenlenen, veri)
    }
    setDuzenlenen(null)
    setYenile((n) => n + 1)
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="flex items-center gap-2 font-baslik text-2xl text-murekkep"><SinemaIkon ad="raf" className="h-7 w-7 text-gise" /> Raf Seçkisi</h1>
      <p className="mt-1 text-sm text-kraft">
        Her ay isteyen her üye rafından 5 yapım seçer ve neden seçtiğini anlatır. Criterion’ın “Closet Picks”inden esinlendi.
      </p>
      <Link to="/raflar" className="mt-1 inline-block text-xs text-deniz hover:underline">
        Daha fazlası: istediğin zaman, istediğin kadar niş raf kur → Raflar
      </Link>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-widest text-gise">{ayAdi(ay)}</p>
        {ay === buAy() && uyeyim && !benimRafim && duzenlenen !== 'yeni' && (
          <button type="button" onClick={() => setDuzenlenen('yeni')} className="rounded-sm bg-muhur px-3 py-1.5 font-govde text-xs text-kagit">
            ＋ Bu ay benim rafım
          </button>
        )}
      </div>
      {kuluplerim && !uyeyim && <p className="mt-1 text-[11px] text-kraft">Raf yayınlamak için bir topluluğa üye olmalısın.</p>}

      {duzenlenen === 'yeni' && (
        <section className="mt-3 rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
          <RafDuzenleyici onKaydet={kaydet} onVazgec={() => setDuzenlenen(null)} />
        </section>
      )}

      {seckiler === null ? (
        <p className="mt-3 text-sm text-kraft">Yükleniyor…</p>
      ) : buAyinRaflari.length === 0 && duzenlenen !== 'yeni' ? (
        <p className="mt-3 text-sm text-kraft">Bu ay henüz raf yayınlanmadı.{ay === buAy() && uyeyim && ' İlk rafı sen koy!'}</p>
      ) : (
        <div className="mt-3 space-y-5">
          {buAyinRaflari.map((secki) => (
            <section key={secki.id} className="rounded-sm bg-kagitKoyu p-4 ring-1 ring-cizgi">
              {duzenlenen === secki.id ? (
                <RafDuzenleyici secki={secki} onKaydet={kaydet} onVazgec={() => setDuzenlenen(null)} />
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    {secki.secenAvatar ? (
                      <img src={secki.secenAvatar} alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-gise" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-kagit font-baslik text-xl text-murekkep ring-2 ring-gise">
                        {secki.secenAdi?.[0]}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="font-baslik text-xl text-murekkep">{secki.baslik || 'Raf seçkisi'}</p>
                      <p className="text-xs text-kraft">
                        Seçen:{' '}
                        <Link to={`/profil/${secki.secenId}`} className="text-deniz hover:underline">
                          {secki.secenId === kullanici.uid ? 'Sen' : secki.secenAdi}
                        </Link>
                      </p>
                    </div>
                    {(secki.secenId === kullanici.uid || yonetici) && (
                      <div className="ml-auto flex shrink-0 gap-3 text-xs">
                        {secki.secenId === kullanici.uid && (
                          <button type="button" onClick={() => setDuzenlenen(secki.id)} className="text-deniz hover:underline">
                            <SinemaIkon ad="kalem" className="-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]" />Düzenle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm('Bu raf silinsin mi?')) return
                            await rafSil(secki.id)
                            setYenile((n) => n + 1)
                          }}
                          className="text-kraft hover:text-muhur"
                        >
                          Sil
                        </button>
                      </div>
                    )}
                  </div>
                  {secki.giris && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-murekkep">{secki.giris}</p>}
                  {secki.filmler?.length ? (
                    <div className="mt-4">
                      <RafGorunumu filmler={secki.filmler} izlenenler={izlenenler} ekleBileseni={ekleButonu(secki.secenId)} />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setDuzenlenen(secki.id)} className="mt-3 text-sm text-deniz hover:underline">
                      Rafın boş — doldurmak için dokun
                    </button>
                  )}
                </>
              )}
            </section>
          ))}
        </div>
      )}

      {gecmisAylar.length > 0 && (
        <section className="mt-8">
          <h2 className="font-baslik text-lg text-murekkep">Geçmiş aylar</h2>
          <div className="mt-3 space-y-6">
            {gecmisAylar.map((a) => (
              <div key={a}>
                <Link to={`/raf-seckisi/${a}`} className="text-[11px] uppercase tracking-widest text-gise hover:underline">
                  {ayAdi(a)} →
                </Link>
                <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {seckiler
                    .filter((s) => s.ay === a && s.filmler?.length)
                    .map((s) => (
                      <div key={s.id} className="min-w-0 rounded-sm bg-kagitKoyu p-3 ring-1 ring-cizgi">
                        <Link to={`/raf-seckisi/${a}`} className="mb-2 block truncate font-baslik text-base text-murekkep hover:text-deniz">
                          {s.baslik || 'Raf seçkisi'} <span className="text-xs text-kraft">· {s.secenAdi}</span>
                        </Link>
                        <RafGorunumu filmler={s.filmler} izlenenler={izlenenler} notlar={false} kucuk />
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {parametreAy && (
        <Link to="/raf-seckisi" className="mt-6 inline-block text-xs text-deniz hover:underline">
          ← Bu ayın rafları
        </Link>
      )}
    </div>
  )
}
