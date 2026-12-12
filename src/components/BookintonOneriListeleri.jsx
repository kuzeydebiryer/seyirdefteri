import { useEffect, useState } from 'react'
import { bookintonListesi } from '../utils/yeniCikanKitaplar.js'
import YatayKaydirma from './YatayKaydirma.jsx'

// 📝 Kitap Öneri Listeleri (v358.4) — Bookinton editörlerinin tematik liste yazıları.
// Yalnızca başlık, görsel ve bağlantı (vitrin); yazının kendisi Bookinton'da okunur.
export default function BookintonOneriListeleri() {
  const [listeler, setListeler] = useState(null)

  useEffect(() => {
    bookintonListesi('oneri')
      .then((v) => setListeler(v.listeler || []))
      .catch(() => setListeler([]))
  }, [])

  if (!listeler?.length) return null

  return (
    <section className="mb-10">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-baslik text-lg text-murekkep">📝 Kitap Öneri Listeleri</h2>
        <a
          href="https://bookinton.com/blog-kategorisi/gundem/kitap-oneri-listeleri/"
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-xs text-kraft hover:text-deniz"
        >
          Tümü · Bookinton ↗
        </a>
      </div>
      <YatayKaydirma>
        {listeler.map((l) => (
          <a key={l.id} href={l.link} target="_blank" rel="noopener noreferrer" className="block shrink-0" style={{ width: 220 }}>
            <div className="aspect-[16/9] overflow-hidden rounded-sm bg-kagitKoyu ring-1 ring-cizgi">
              {l.gorsel && <img src={l.gorsel} alt="" className="h-full w-full object-cover" loading="lazy" />}
            </div>
            <p className="mt-1 line-clamp-2 text-xs leading-snug text-murekkep hover:text-deniz">{l.baslik}</p>
          </a>
        ))}
      </YatayKaydirma>
    </section>
  )
}
