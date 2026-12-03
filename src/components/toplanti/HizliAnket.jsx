import { useEffect, useState } from 'react'
import { anketeOyVer, anketiBitir, anketOlustur, anketOylariniDinle, oySay } from '../../utils/hizliAnket.js'

// ⚡ Hızlı anket sekmesi (sabit koyu palet). Moderatör soru + 2–5 seçenek açar; herkes tek oy verir
// (değiştirebilir), sonuçlar canlı çubuklarla görünür; "Bitir" ile sonuç kalıcı olarak yazılır.
// taslak: "En çok ayrışan ölçüt"ten gelen hazır soru (moderatör düzenleyip gönderir).
const ALTIN = '#C9A227'

function AnketKarti({ eid, anket, benimUid, adim, moderatorMu }) {
  const [oylar, setOylar] = useState([])
  const [hata, setHata] = useState('')
  useEffect(() => anketOylariniDinle(eid, anket.id, setOylar, () => {}), [eid, anket.id])
  const acik = anket.durum === 'acik'
  const sayim = acik ? oySay(anket.secenekler.length, oylar) : anket.sonuclar?.length ? anket.sonuclar : oySay(anket.secenekler.length, oylar)
  const toplam = sayim.reduce((t, x) => t + x, 0)
  const enCok = Math.max(1, ...sayim)
  const benim = oylar.find((o) => o.uid === benimUid)?.secenek

  return (
    <div className={`rounded-md p-3 ring-1 ${acik ? 'bg-white/10 ring-[#ffd84d]/60' : 'bg-white/5 ring-white/10'}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: acik ? '#ffd84d' : '#b9b2a3' }}>
        {acik ? '⚡ Anket sürüyor' : 'Anket bitti'} · {toplam} oy{anket.kaynak ? ` · ${anket.kaynak}` : ''}
      </p>
      <p className="mt-1 font-baslik text-lg leading-snug text-white">{anket.soru}</p>
      <ul className="mt-2 space-y-1.5">
        {anket.secenekler.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              disabled={!acik}
              onClick={() => anketeOyVer(eid, anket.id, benimUid, adim, i).catch(() => setHata('Oy verilemedi.'))}
              className={`relative w-full overflow-hidden rounded-sm px-2 py-1.5 text-left text-sm ring-1 ${benim === i ? 'ring-[#ffd84d]' : 'ring-white/15'} ${acik ? 'hover:ring-white/50' : ''}`}
            >
              <span className="absolute inset-y-0 left-0 transition-all duration-500" style={{ width: `${(sayim[i] / enCok) * 100}%`, background: benim === i ? 'rgba(255,216,77,.35)' : 'rgba(77,163,255,.28)' }} />
              <span className="relative flex justify-between gap-2 text-white">
                <span>
                  {benim === i && '✓ '}
                  {s}
                </span>
                <b>{sayim[i]}</b>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {acik && benim == null && <p className="mt-1 text-[11px] text-[#d9d2c3]">Bir seçeneğe dokunarak oy ver (sonra değiştirebilirsin).</p>}
      {acik && moderatorMu && (
        <button
          type="button"
          onClick={() => anketiBitir(eid, anket.id, oySay(anket.secenekler.length, oylar)).catch(() => setHata('Bitirilemedi.'))}
          className="mt-2 rounded-full px-3 py-1 text-xs font-bold text-[#0b0b10]"
          style={{ background: ALTIN }}
        >
          🏁 Anketi bitir
        </button>
      )}
      {hata && <p className="mt-1 text-[11px] text-[#ffb4b4]">{hata}</p>}
    </div>
  )
}

export default function HizliAnket({ eid, anketler, benimUid, adim, moderatorMu, taslak, taslakKullanildi }) {
  const [soru, setSoru] = useState('')
  const [secenekler, setSecenekler] = useState('Evet\nHayır\nKararsızım')
  const [kaynak, setKaynak] = useState('')
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')

  useEffect(() => {
    if (!taslak) return
    setSoru(taslak.soru)
    setSecenekler(taslak.secenekler.join('\n'))
    setKaynak(taslak.kaynak || '')
    taslakKullanildi?.()
  }, [taslak, taslakKullanildi])

  async function gonder(e) {
    e.preventDefault()
    const liste = secenekler
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!soru.trim() || liste.length < 2 || liste.length > 5) return setHata('Bir soru ve 2–5 seçenek yaz.')
    setMesgul(true)
    setHata('')
    try {
      await anketOlustur(eid, benimUid, { soru: soru.trim(), secenekler: liste, kaynak })
      setSoru('')
      setKaynak('')
    } catch (er) {
      setHata(er?.message?.includes('permission') ? 'Anketi yalnızca moderatör açabilir.' : 'Anket açılamadı.')
    } finally {
      setMesgul(false)
    }
  }

  return (
    <div className="space-y-3">
      {moderatorMu && (
        <form onSubmit={gonder} className="space-y-1.5 rounded-sm bg-white/5 p-2 ring-1 ring-white/10">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C9A227]">Yeni hızlı anket</p>
          <input
            value={soru}
            onChange={(e) => setSoru(e.target.value)}
            maxLength={200}
            placeholder="Soru (ör. Final sizce umut mu, yenilgi mi?)"
            className="w-full rounded-sm bg-white/10 px-2 py-1.5 text-sm text-white placeholder-[#b9b2a3] ring-1 ring-white/20"
          />
          <textarea
            value={secenekler}
            onChange={(e) => setSecenekler(e.target.value)}
            rows={3}
            placeholder="Her satıra bir seçenek (2–5)"
            className="w-full rounded-sm bg-white/10 px-2 py-1.5 text-xs text-white placeholder-[#b9b2a3] ring-1 ring-white/20"
          />
          <button type="submit" disabled={mesgul} className="rounded-full px-3 py-1 text-xs font-bold text-[#0b0b10] disabled:opacity-50" style={{ background: ALTIN }}>
            ⚡ Anketi herkese aç
          </button>
          {hata && <p className="text-[11px] text-[#ffb4b4]">{hata}</p>}
        </form>
      )}
      {anketler.length === 0 && <p className="text-sm text-[#b9b2a3]">{moderatorMu ? 'Henüz anket yok.' : 'Moderatör bir anket açınca burada oy vereceksin.'}</p>}
      {anketler.map((a) => (
        <AnketKarti key={a.id} eid={eid} anket={a} benimUid={benimUid} adim={adim} moderatorMu={moderatorMu} />
      ))}
    </div>
  )
}
