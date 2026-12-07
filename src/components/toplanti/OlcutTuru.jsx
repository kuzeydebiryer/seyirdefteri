import { useEffect, useMemo, useState } from 'react'
import OlcutRadari from '../OlcutRadari.jsx'
import { olcutAdi, olcutKisaAdi, olcutleriKur, olcutOrtalamasi } from '../../data/puanOlcutleri.js'
import { arsivYaz, olcutNotuEkle, olcutNotuSil, olcutuGuncelle, sonDeger, sonHali, turSirasiKur, uzlasmaEtiketi } from '../../utils/olcutTuru.js'

// 📊 Ölçüt Turu (Sinema Odası, toplantı sonu). Sabit koyu sinema paleti.
// bos   → herkes İnceleme Defteri'nden zarfını mühürler; moderatör "Zarfları Aç" der
// acik  → ölçütler tek tek: zarflar o ölçüt için açılır (kartlar), uzlaşı/ayrışma, sohbet notları,
//         isteyen puanını değiştirir (🔄); moderatör ilerletir
// bitti → önce/sonra kulüp radarı + özet; herkesin son puanı film sayfasına işlenir, arşiv yazılır
const ALTIN = '#C9A227'
const SARI = '#ffd84d'
const MAVI = '#4da3ff'
const y = (n) => (n == null ? '—' : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }))
const ort = (d) => (d.length ? Math.round((d.reduce((t, x) => t + x, 0) / d.length) * 100) / 100 : null)

const STIL = `
@keyframes sdOlcutAc { 0% { transform: perspective(600px) rotateY(90deg); opacity: 0 } 100% { transform: perspective(600px) rotateY(0); opacity: 1 } }
.sd-olcut-ac { animation: sdOlcutAc .55s cubic-bezier(.2,.8,.2,1) both }
@media (prefers-reduced-motion: reduce) { .sd-olcut-ac { animation: none } }
`

function Dugme({ children, onClick, disabled, birincil, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded-full px-4 py-2 text-sm font-bold transition disabled:opacity-40 ${birincil ? 'text-[#0b0b10] hover:brightness-110' : 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20'}`}
      style={birincil ? { background: ALTIN } : undefined}
    >
      {children}
    </button>
  )
}

// Koyu zeminde yarımlı 5 yıldız seçici.
function KoyuYildiz({ deger, onSec }) {
  const [hover, setHover] = useState(null)
  const g = hover ?? deger ?? 0
  return (
    <div className="inline-flex text-3xl leading-none" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="relative inline-block">
          <span style={{ color: 'rgba(255,255,255,.18)' }}>★</span>
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ color: SARI, width: `${Math.max(0, Math.min(1, g - (n - 1))) * 100}%` }}>
            ★
          </span>
          <button type="button" className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(n - 0.5)} onClick={() => onSec(n - 0.5)} aria-label={`${n - 0.5} yıldız`} />
          <button type="button" className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(n)} onClick={() => onSec(n)} aria-label={`${n} yıldız`} />
        </span>
      ))}
    </div>
  )
}

export default function OlcutTuru({ etkinlik, kunye, olcutTuru, onPuanlar, onPuanlarHazir, zarflar, notlar, benimUid, adim, moderatorMu, durumYaz, kucult, buyut }) {
  const { durum, sira, indeks } = olcutTuru
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')
  const [notMetni, setNotMetni] = useState('')
  const turler = (kunye?.turler || []).join(', ')
  const tanimlar = useMemo(() => Object.fromEntries(olcutleriKur(turler).map((o) => [o.key, o])), [turler])
  const adlar = useMemo(() => ({ ...zarflar }), [zarflar])
  const kisiler = useMemo(
    () =>
      [...new Set([...Object.keys(zarflar), ...Object.keys(onPuanlar).filter((u) => onPuanlar[u]?.olcutler || onPuanlar[u]?.sonOlcutler)])].sort((a, b) =>
        (adlar[a] || '').localeCompare(adlar[b] || '', 'tr')
      ),
    [zarflar, onPuanlar, adlar]
  )

  async function islem(fn) {
    setMesgul(true)
    setHata('')
    try {
      await fn()
    } catch (e) {
      setHata(e?.message?.includes('permission') ? 'Bu işlem için yetkin yok ya da tur durumu değişti.' : e?.message || 'İşlem yapılamadı.')
    } finally {
      setMesgul(false)
    }
  }

  // Moderatör: zarflar açılınca (artık okunabilir) sırayı ayrışmaya göre kur ve yaz.
  useEffect(() => {
    if (!moderatorMu || durum !== 'acik' || sira || !onPuanlarHazir) return
    const t = setTimeout(() => {
      durumYaz({ olcutTuru: { sira: turSirasiKur(Object.keys(tanimlar), onPuanlar), indeks: 0 } }).catch(() => {})
    }, 600)
    return () => clearTimeout(t)
  }, [moderatorMu, durum, sira, onPuanlarHazir, onPuanlar, tanimlar, durumYaz])

  const ustSatir = (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em]" style={{ color: SARI }}>
        ✉️ Ölçüt Turu
      </p>
      {kucult && (
        <button type="button" onClick={kucult} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white ring-1 ring-white/20">
          ▾ Küçült
        </button>
      )}
      {buyut && (
        <button type="button" onClick={buyut} className="rounded-full bg-white/10 px-3 py-1 text-xs text-white ring-1 ring-white/20">
          ⛶ Büyük ekranda aç
        </button>
      )}
    </div>
  )

  if (durum === 'bos') {
    const muhurleyenler = Object.entries(zarflar)
    return (
      <div className="text-center">
        {ustSatir}
        <h3 className="font-baslik text-2xl text-white">Zarflar masada</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#d9d2c3]">
          Toplantıdan önce İnceleme Defteri’nden mühürlenen ölçütlü puanlar burada, ölçüt ölçüt birlikte açılır. Her ölçütte puanları görüp konuşur, isteyen
          puanını değiştirir.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {muhurleyenler.length === 0 && <p className="text-xs text-[#b9b2a3]">Henüz kimse zarfını mühürlemedi.</p>}
          {muhurleyenler.map(([uid, ad]) => (
            <div key={uid} className="w-20 rounded-md bg-[#1f1f2e] p-2 text-center ring-1 ring-[#C9A227]/60">
              <p className="text-2xl">✉️</p>
              <p className="truncate text-[11px] text-white">{uid === benimUid ? 'Sen' : ad}</p>
            </div>
          ))}
        </div>
        {!zarflar[benimUid] && (
          <p className="mt-3 text-xs" style={{ color: SARI }}>
            Senin zarfın yok. Tur başlamadan İnceleme Defteri’ndeki “Mühürlü zarfım” bölümünden puanlayabilirsin.
          </p>
        )}
        {moderatorMu ? (
          <div className="mt-5">
            <Dugme birincil disabled={mesgul || muhurleyenler.length === 0} onClick={() => islem(() => durumYaz({ olcutTuru: { durum: 'acik', sira: null, indeks: 0 } }))}>
              ✉️ Zarfları Aç ve Turu Başlat
            </Dugme>
            <p className="mt-2 text-[11px] text-[#b9b2a3]">Başlayınca zarflar donar; değişiklikler yalnızca turda, ölçüt ölçüt yapılır.</p>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[#b9b2a3]">Moderatör turu başlatınca burada açılır.</p>
        )}
        {hata && <p className="mt-2 text-xs text-[#ffb4b4]">{hata}</p>}
      </div>
    )
  }

  if (durum === 'acik' && !sira) {
    return (
      <div className="text-center">
        {ustSatir}
        <p className="py-8 text-sm text-[#d9d2c3]">Zarflar açılıyor, ölçüt sırası hazırlanıyor…</p>
      </div>
    )
  }

  if (durum === 'acik') {
    const i = Math.min(indeks || 0, sira.length - 1)
    const key = sira[i]
    const tanim = tanimlar[key] || { ad: olcutAdi(key), aciklama: '' }
    const onceler = kisiler.map((u) => onPuanlar[u]?.olcutler?.[key]).filter((v) => typeof v === 'number')
    const sonlar = kisiler.map((u) => sonDeger(onPuanlar[u], key)).filter((v) => typeof v === 'number')
    const onceOrt = ort(onceler)
    const sonOrt = ort(sonlar)
    const etiket = uzlasmaEtiketi(sonlar)
    const benim = onPuanlar[benimUid]
    const benimSon = sonDeger(benim, key)
    const benimDegisti = typeof benim?.sonOlcutler?.[key] === 'number'
    const buNotlar = notlar.filter((n) => n.olcut === key)
    const git = (n) => islem(() => durumYaz({ olcutTuru: { indeks: n } }))
    const notGonder = () => {
      const m = notMetni.trim()
      if (!m) return
      islem(async () => {
        await olcutNotuEkle(etkinlik.id, benimUid, adim, key, m)
        setNotMetni('')
      })
    }
    return (
      <div>
        <style>{STIL}</style>
        {ustSatir}
        <div className="mb-3 flex flex-wrap gap-1">
          {sira.map((k, n) => (
            <button
              key={k}
              type="button"
              disabled={!moderatorMu}
              onClick={() => git(n)}
              className={`rounded-full px-2 py-0.5 text-[10px] ring-1 ${n === i ? 'font-bold text-[#0b0b10] ring-transparent' : n < i ? 'bg-white/5 text-[#8f8a7e] ring-white/10' : 'bg-white/10 text-white ring-white/20'}`}
              style={n === i ? { background: ALTIN } : undefined}
              title={olcutAdi(k)}
            >
              {olcutKisaAdi(k)}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#b9b2a3]">
          Ölçüt {i + 1} / {sira.length}
        </p>
        <h3 className="font-baslik text-2xl text-white sm:text-3xl">{tanim.ad}</h3>
        {tanim.aciklama && <p className="mt-0.5 text-sm text-[#d9d2c3]">{tanim.aciklama}</p>}

        <div key={key} className="mt-4 flex flex-wrap gap-2">
          {kisiler.map((u, n) => {
            const once = onPuanlar[u]?.olcutler?.[key]
            const son = sonDeger(onPuanlar[u], key)
            const degisti = typeof onPuanlar[u]?.sonOlcutler?.[key] === 'number' && son !== once
            return (
              <div
                key={u}
                className="sd-olcut-ac w-24 rounded-md bg-[#1f1f2e] p-2 text-center ring-1 ring-white/15"
                style={{ animationDelay: `${n * 180}ms`, boxShadow: u === benimUid ? `0 0 0 2px ${SARI}` : undefined }}
              >
                <p className="font-baslik text-3xl leading-none" style={{ color: once == null && son == null ? '#6f6a60' : SARI }}>
                  {y(degisti ? son : once ?? son)}
                  <span className="text-sm text-[#b9b2a3]">★</span>
                </p>
                {degisti && <p className="mt-0.5 text-[10px] text-[#7bd88f]">🔄 {y(once)} → {y(son)}</p>}
                <p className="mt-1 truncate text-[11px] text-white">{u === benimUid ? 'Sen' : adlar[u] || 'Üye'}</p>
              </div>
            )
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="text-[#d9d2c3]">
            Kulüp: <b className="text-white">{y(sonOrt)} ★</b>
            {onceOrt != null && sonOrt != null && Math.abs(onceOrt - sonOrt) >= 0.05 && <span className="text-[#7bd88f]"> (zarfta {y(onceOrt)})</span>}
          </span>
          {etiket && (
            <span className="rounded-full px-2 py-0.5 text-xs font-bold text-[#0b0b10]" style={{ background: etiket.renk }}>
              {etiket.ad} · fark {y(Math.max(...sonlar) - Math.min(...sonlar))}
            </span>
          )}
        </div>

        <div className="mt-4 rounded-md bg-white/5 p-3 ring-1 ring-white/10">
          <p className="text-xs text-[#b9b2a3]">Konuştuktan sonra fikrin değiştiyse:</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <KoyuYildiz deger={benimSon} onSec={(v) => islem(() => olcutuGuncelle(etkinlik.id, benimUid, key, v))} />
            {benimDegisti && (
              <button type="button" onClick={() => islem(() => olcutuGuncelle(etkinlik.id, benimUid, key, null))} className="text-xs text-[#b9b2a3] underline">
                zarftaki puanıma dön ({y(benim?.olcutler?.[key])})
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold text-[#d9d2c3]">💬 Bu ölçüt üzerine notlar {buNotlar.length > 0 && `(${buNotlar.length})`}</p>
          <ul className="mt-1 space-y-1">
            {buNotlar.map((n) => (
              <li key={n.id} className="flex items-start gap-2 rounded-sm bg-white/5 px-2 py-1.5 text-sm ring-1 ring-white/10">
                <span className="min-w-0 flex-1 text-white">
                  <b style={{ color: MAVI }}>{n.uid === benimUid ? 'Sen' : n.ad}:</b> {n.metin}
                </span>
                {(n.uid === benimUid || moderatorMu) && (
                  <button type="button" onClick={() => islem(() => olcutNotuSil(etkinlik.id, n.id))} className="text-xs text-[#b9b2a3]" aria-label="Notu sil">
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <input
              value={notMetni}
              onChange={(e) => setNotMetni(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && notGonder()}
              maxLength={500}
              placeholder={`${tanim.ad} hakkında bir cümle (film sayfasında kalır)`}
              className="min-w-0 flex-1 rounded-sm bg-white/10 px-2 py-1.5 text-sm text-white ring-1 ring-white/20 placeholder:text-[#8f8a7e]"
            />
            <Dugme onClick={notGonder} disabled={mesgul || !notMetni.trim()}>
              Ekle
            </Dugme>
          </div>
        </div>

        {moderatorMu ? (
          <div className="mt-5 flex flex-wrap justify-center gap-2 border-t border-white/10 pt-4">
            <Dugme disabled={mesgul || i === 0} onClick={() => git(i - 1)}>
              ← Önceki
            </Dugme>
            {i < sira.length - 1 ? (
              <Dugme birincil disabled={mesgul} onClick={() => git(i + 1)}>
                Sonraki ölçüt →
              </Dugme>
            ) : (
              <Dugme
                birincil
                disabled={mesgul}
                onClick={() =>
                  window.confirm('Tur bitsin mi? Herkesin son puanları film sayfasına işlenir ve özet arşivlenir.') &&
                  islem(async () => {
                    await arsivYaz(etkinlik, sira, onPuanlar, adlar, notlar)
                    await durumYaz({ olcutTuru: { durum: 'bitti' } })
                  })
                }
              >
                🏁 Turu Bitir
              </Dugme>
            )}
          </div>
        ) : (
          <p className="mt-5 border-t border-white/10 pt-3 text-center text-[11px] text-[#b9b2a3]">Moderatör ölçütler arasında ilerletir.</p>
        )}
        {hata && <p className="mt-2 text-center text-xs text-[#ffb4b4]">{hata}</p>}
      </div>
    )
  }

  // bitti: özet
  const anahtarlar = sira || Object.keys(tanimlar)
  const satirlar = anahtarlar
    .map((k) => {
      const once = kisiler.map((u) => onPuanlar[u]?.olcutler?.[k]).filter((v) => typeof v === 'number')
      const son = kisiler.map((u) => sonDeger(onPuanlar[u], k)).filter((v) => typeof v === 'number')
      return { k, once: ort(once), son: ort(son), etiket: uzlasmaEtiketi(son), notSayisi: notlar.filter((n) => n.olcut === k).length }
    })
    .filter((s) => s.son != null)
  const onceRadar = Object.fromEntries(satirlar.filter((s) => s.once != null).map((s) => [s.k, s.once]))
  const sonRadar = Object.fromEntries(satirlar.map((s) => [s.k, s.son]))
  const degisenSayisi = kisiler.reduce((t, u) => t + Object.keys(onPuanlar[u]?.sonOlcutler || {}).filter((k) => onPuanlar[u].sonOlcutler[k] !== onPuanlar[u].olcutler?.[k]).length, 0)
  const benimOrt = olcutOrtalamasi(sonHali(onPuanlar[benimUid]))
  return (
    <div>
      {ustSatir}
      <h3 className="text-center font-baslik text-2xl text-white">Tur tamamlandı</h3>
      <p className="mt-1 text-center text-sm text-[#d9d2c3]">
        {satirlar.length} ölçüt · {kisiler.length} kişi · tartışmada {degisenSayisi} puan değişti
        {benimOrt != null && <> · senin ölçüt ortalaman {y(benimOrt)} ★</>}
      </p>
      <div className="mt-3 flex justify-center">
        <OlcutRadari
          koyu
          boyut={300}
          eksenler={anahtarlar}
          seriler={[
            { ad: 'Zarflarda', degerler: onceRadar, renk: '#8f8a7e' },
            { ad: 'Tur sonunda', degerler: sonRadar, renk: MAVI },
          ]}
        />
      </div>
      <ul className="mt-3 divide-y divide-white/10 text-sm">
        {satirlar.map((s) => (
          <li key={s.k} className="flex items-center gap-2 py-1.5">
            <span className="min-w-0 flex-1 truncate text-white">{olcutAdi(s.k)}</span>
            {s.notSayisi > 0 && <span className="text-[11px] text-[#b9b2a3]">💬 {s.notSayisi}</span>}
            {s.etiket && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.etiket.renk }} title={s.etiket.ad} />}
            <span className="w-24 text-right text-[#d9d2c3]">
              {s.once != null && Math.abs(s.once - s.son) >= 0.05 ? (
                <>
                  <span className="text-[#8f8a7e]">{y(s.once)} → </span>
                  <b className="text-white">{y(s.son)}</b>
                </>
              ) : (
                <b className="text-white">{y(s.son)}</b>
              )}{' '}
              ★
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-[11px] text-[#b9b2a3]">Herkesin son puanı film sayfasına işlenir; tur özeti filmin sayfasındaki Ölçüt Karnesi’nin altında kalır.</p>
    </div>
  )
}
