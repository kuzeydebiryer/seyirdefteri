// 🎞️ Seyirdefteri'nin sinemasal simge seti — emojilerin yerine, tek çizgi kalınlığında, currentColor
// ile boyanan 24×24 SVG'ler. Hepsi özgün çizim; marka logosu kullanılmaz (Raf Seçkisi'ndeki numaralı
// sırtlar koleksiyon sürümlerine bir selam, logo değil).
// Kullanım: <SinemaIkon ad="raf" className="h-5 w-5 text-gise" />
const CIZIMLER = {
  // 📚 Raf Seçkisi — numaralı sırtlarıyla rafta duran koleksiyon kutuları
  raf: (
    <>
      <path d="M2.5 20.5h19" />
      <rect x="4" y="6" width="3.2" height="14.5" rx=".4" />
      <rect x="7.8" y="4" width="3.2" height="16.5" rx=".4" />
      <rect x="11.6" y="6.8" width="3.2" height="13.7" rx=".4" />
      <rect x="16.2" y="6.4" width="3.2" height="13.6" rx=".4" transform="rotate(10 17.8 20)" />
      <path d="M4 9h3.2M7.8 7h3.2M11.6 9.8h3.2" />
      <path d="M4 17.5h3.2M7.8 17.5h3.2M11.6 17.5h3.2" strokeWidth="1" />
    </>
  ),
  // 🎯 Ne izlesem? — film şeridinde vizörle seçilmiş tek kare
  secim: (
    <>
      <rect x="2" y="8" width="20" height="8" rx="1" />
      <path d="M8 8v8M16 8v8" />
      <path d="M3.5 6.5h0M6 6.5h0M18 6.5h0M20.5 6.5h0M3.5 17.5h0M6 17.5h0M18 17.5h0M20.5 17.5h0" strokeWidth="2" />
      <path d="M8.5 4H6.5v2M15.5 4h2v2M8.5 20H6.5v-2M15.5 20h2v-2" />
      <path d="M11 10.6l3 1.4-3 1.4z" fill="currentColor" stroke="none" />
    </>
  ),
  // 🎭 Ruh hâli — gülen ve hüzünlü maske
  maske: (
    <>
      <path d="M2.5 4.5c2.8 1.2 5.6 1.2 8.5 0v5.2c0 3-1.9 5.3-4.25 5.3S2.5 12.7 2.5 9.7z" />
      <path d="M4.6 8h1.3M7.6 8h1.3M5 11c1 1 2.5 1 3.5 0" />
      <path d="M13 9c2.8 1.2 5.7 1.2 8.5 0v5.2c0 3-1.9 5.3-4.25 5.3S13 17.2 13 14.2z" />
      <path d="M15.1 12.5h1.3M18.1 12.5h1.3M15.6 16.5c1-1 2.5-1 3.5 0" />
    </>
  ),
  // 🎞️ Sinematek — iki makaralı projeksiyon makinesi
  projektor: (
    <>
      <circle cx="7.5" cy="6.5" r="3.3" />
      <circle cx="15.5" cy="6" r="3.8" />
      <circle cx="7.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="6" r=".9" fill="currentColor" stroke="none" />
      <rect x="3.5" y="11" width="13" height="7" rx="1" />
      <path d="M16.5 13l4.5-1.8v6.6L16.5 16M7 18v2.5M13 18v2.5M6 14.5h4" />
    </>
  ),
  // 🍿 Birlikte ne izlesek — yan yana iki sinema koltuğu
  koltuklar: (
    <>
      <path d="M3.5 13V8a2.2 2.2 0 0 1 2.2-2.2h1.6A2.2 2.2 0 0 1 9.5 8v5" />
      <path d="M2.5 13h8v3h-8zM3.5 16v3M9.5 16v3" />
      <path d="M14.5 13V8a2.2 2.2 0 0 1 2.2-2.2h1.6A2.2 2.2 0 0 1 20.5 8v5" />
      <path d="M13.5 13h8v3h-8zM14.5 16v3M20.5 16v3" />
    </>
  ),
  // 🎬 Yönetmen dosyası — yönetmen sandalyesi
  sandalye: (
    <>
      <path d="M6 3.5h12v4H6z" />
      <path d="M7 7.5v4.5M17 7.5v4.5M4.5 10h3M16.5 10h3M5 12h14" />
      <path d="M7 12l10 8M17 12L7 20" />
    </>
  ),
  // 💬 Yorumlar — perdede altyazı
  altyazi: (
    <>
      <rect x="2.5" y="3.5" width="19" height="13.5" rx="1.5" />
      <path d="M7 12.2h10M9 14.6h6" />
      <path d="M9 21h6M12 17v4" />
    </>
  ),
  // 💭 Bugünün düşüncesi — iç ses (voice-over) mikrofonu
  icSes: (
    <>
      <rect x="9" y="2.5" width="6" height="10.5" rx="3" />
      <path d="M9 6.5h6M9 9h6" strokeWidth="1" />
      <path d="M5.5 10a6.5 6.5 0 0 0 13 0" />
      <path d="M12 16.5v4M8.5 20.5h7" />
    </>
  ),
  // 📖 Kitap
  kitap: (
    <>
      <path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z" />
      <path d="M12 6.5V19.5" />
    </>
  ),
  // 📌 Seyir Panosu — iğneli storyboard
  storyboard: (
    <>
      <rect x="3" y="5" width="8" height="6" rx=".6" />
      <rect x="13" y="5" width="8" height="6" rx=".6" />
      <rect x="3" y="13.5" width="8" height="6" rx=".6" />
      <rect x="13" y="13.5" width="8" height="6" rx=".6" />
      <circle cx="12" cy="3" r="1.3" fill="currentColor" stroke="none" />
    </>
  ),
  // 📢 Etkinlik Habercisi — yönetmen megafonu
  megafon: (
    <>
      <path d="M3 10v4h3l9 5V5l-9 5H3z" />
      <path d="M18.5 9a4 4 0 0 1 0 6M7.5 14.5l1.2 5h2.2l-1-4.3" />
    </>
  ),
  // 🏆 Ödül törenleri — festival defne dalları ve yıldız
  defne: (
    <>
      <path d="M8.5 20.5C4.5 18 3 13 5 7M15.5 20.5c4-2.5 5.5-7.5 3.5-13.5" />
      <path d="M5.6 17c-1.6.1-2.7-.9-2.7-.9s1-1.1 2.6-1.1M4.5 13.4c-1.5-.3-2.2-1.5-2.2-1.5s1.3-.7 2.7-.3M4.6 9.8c-1.2-.7-1.5-2-1.5-2s1.4-.3 2.4.5" />
      <path d="M18.4 17c1.6.1 2.7-.9 2.7-.9s-1-1.1-2.6-1.1M19.5 13.4c1.5-.3 2.2-1.5 2.2-1.5s-1.3-.7-2.7-.3M19.4 9.8c1.2-.7 1.5-2 1.5-2s-1.4-.3-2.4.5" />
      <path d="M12 5.2l1.1 2.2 2.4.3-1.75 1.7.42 2.4L12 10.7l-2.17 1.1.42-2.4L8.5 7.7l2.4-.3z" />
    </>
  ),
  // 🎬 Kulüp — klaket
  klaket: (
    <>
      <rect x="3" y="10" width="18" height="10" rx="1" />
      <path d="M3 10V7.8L19.6 4l.7 2.9L3 10" />
      <path d="M7.4 6.8l2.2 2.3M12 5.8l2.2 2.3M16.5 4.8l2.2 2.3" />
      <path d="M3 14h18" />
    </>
  ),
  // ⭐ Öne çıkan etkinlikler — sinema bileti
  bilet: (
    <>
      <path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" />
      <path d="M15.5 7v10" strokeDasharray="1.4 1.6" />
      <path d="M6.5 10.5h5.5M6.5 13.5h3.5" />
    </>
  ),
  // 📺 Dizi — antenli eski televizyon
  tv: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8.5 3l3.5 4 3.5-4" />
      <rect x="5.5" y="9.5" width="10" height="8" rx="1" />
      <circle cx="18.3" cy="11.5" r=".9" />
      <path d="M17.6 15h1.4" />
    </>
  ),
  // 📡 Platformlar / dijital — yayın dalgalı oynat düğmesi
  yayin: (
    <>
      <path d="M10.2 9.4v5.2l4.2-2.6z" fill="currentColor" stroke="none" />
      <path d="M7.2 7.6a6.2 6.2 0 0 0 0 8.8M16.8 7.6a6.2 6.2 0 0 1 0 8.8M4.6 5a9.8 9.8 0 0 0 0 14M19.4 5a9.8 9.8 0 0 1 0 14" />
    </>
  ),
  // 🎪 Festival — ampullü sinema cephesi tabelası
  festival: (
    <>
      <rect x="3" y="7" width="18" height="7.5" rx="1" />
      <path d="M5 4.5h0M8.5 4.5h0M12 4.5h0M15.5 4.5h0M19 4.5h0" strokeWidth="2.2" />
      <path d="M7 10.8h10" />
      <path d="M5.5 14.5V20M18.5 14.5V20M3 20h18" />
    </>
  ),
  // 📝 Yazı — daktilo
  daktilo: (
    <>
      <path d="M7.5 3.5h9v6h-9z" />
      <path d="M9.5 5.8h5M9.5 7.6h3" strokeWidth="1" />
      <rect x="4" y="9.5" width="16" height="5" rx="1" />
      <path d="M2.5 14.5h19L20 20H4z" />
      <path d="M6.8 17.3h0M9.8 17.3h0M12.8 17.3h0M15.8 17.3h0M18 17.3h0" strokeWidth="2" />
    </>
  ),
  // ✈️ Gezi — valiz
  valiz: (
    <>
      <rect x="4" y="7" width="16" height="12.5" rx="2" />
      <path d="M9 7V4.5h6V7M9 7v12.5M15 7v12.5M7 21h0M17 21h0" />
    </>
  ),
  // 👥 Topluluk / takip — perdeye bakan seyirciler
  seyirciler: (
    <>
      <path d="M3 3.5h18v5H3z" />
      <circle cx="6" cy="14" r="2" />
      <circle cx="12" cy="14" r="2" />
      <circle cx="18" cy="14" r="2" />
      <path d="M2.5 21a3.5 3.5 0 0 1 7 0M8.5 21a3.5 3.5 0 0 1 7 0M14.5 21a3.5 3.5 0 0 1 7 0" />
    </>
  ),
  // 📨 Başvurular — zarf
  zarf: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="1.5" />
      <path d="M3.5 7l8.5 6.5L20.5 7" />
    </>
  ),
  // 🔔 Bildirim açık / kapalı
  zil: (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  zilKapali: (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0M4 4l16 16" />
    </>
  ),
  // 🖼️ Sanat — çerçeve
  cerceve: (
    <>
      <rect x="3" y="4" width="18" height="16" rx=".6" />
      <rect x="6" y="7" width="12" height="10" />
      <path d="M7 16l3.5-4 2.5 3 2-2 2 3" />
      <circle cx="15.2" cy="9.8" r="1" />
    </>
  ),
  // 🎵 Film/dizi müziği — notalar
  nota: (
    <>
      <path d="M9 17.5V6l10-2v11.5M9 9.5l10-2" />
      <circle cx="7" cy="17.5" r="2" />
      <circle cx="17" cy="15.5" r="2" />
    </>
  ),
  // 🗳️ Öneriler / oylama — oy sandığı
  oy: (
    <>
      <path d="M9 3.5h6v8H9z" />
      <path d="M10.5 7.3l1.1 1.1 1.9-2.1" />
      <rect x="4" y="11.5" width="16" height="9" rx="1" />
      <path d="M8.5 11.5h7" />
    </>
  ),
  // 📅 Yakında / takvim — gösterim takvimi
  takvim: (
    <>
      <rect x="3" y="5" width="18" height="15.5" rx="1.5" />
      <path d="M3 9.5h18M8 3v4M16 3v4" />
      <path d="M10.6 12.4v4.4l3.6-2.2z" fill="currentColor" stroke="none" />
    </>
  ),
  // 🎞️ Listeler / medya — film şeridi
  serit: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="1" />
      <path d="M9.5 2.5v19M14.5 2.5v19M9.5 8h5M9.5 13.5h5M9.5 19h5" />
      <path d="M7.8 5h0M7.8 9h0M7.8 13h0M7.8 17h0M16.2 5h0M16.2 9h0M16.2 13h0M16.2 17h0" strokeWidth="1.8" />
    </>
  ),
  // 🎲 Sinema oyunları — soru işaretli kare
  bilmece: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="1.5" />
      <path d="M3 7.5h18M3 16.5h18" strokeWidth="1" />
      <path d="M10 10.4a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.5" />
      <path d="M12 15.4h0" strokeWidth="2.2" />
    </>
  ),
  // 📚 Kulüp hafızası — arşiv kutusu
  arsiv: (
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M4.5 8v11a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V8M10 12h4" />
    </>
  ),
  // 📝 İncelemeler / defter — raptiyeli senaryo
  senaryo: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <circle cx="8" cy="7" r=".9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="12" r=".9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="17" r=".9" fill="currentColor" stroke="none" />
      <path d="M11 7h5M12.5 9.6h3M11 12.2h5M12.5 14.8h3M11 17.4h4" />
    </>
  ),
  // 📰 Haberler — gazete
  gazete: (
    <>
      <path d="M4 5h13v14a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 19z" />
      <path d="M17 9h3v10a1.5 1.5 0 0 1-3 0" />
      <path d="M7 8h7M7 11h7M7 14h4M7 17h7" />
    </>
  ),
  // 💬 Alıntılar — replik tırnakları
  tirnak: (
    <>
      <path d="M4.5 17c2.5-1 4-3.3 4-6V7H4v5h4.5" />
      <path d="M14 17c2.5-1 4-3.3 4-6V7h-4.5v5H18" />
    </>
  ),
  // ⭐ Puanlama — Şöhret Kaldırımı yıldızı
  yildiz: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M12 6.3l1.6 3.3 3.6.5-2.6 2.5.6 3.6L12 14.5l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" />
      <path d="M8.5 18.6h7" />
    </>
  ),
  harita: <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" />,
  ucak: <path d="M21 3.5L3 10.8l7 2.6 2.6 7.1zM10 13.4L21 3.5" />,
  yatak: <path d="M3 6.5V20M3 12h18v8M3 16.5h18M5.5 12V9.8h4.5V12" />,
  // 🎧 Sesli kitap — kulaklık
  kulaklik: (
    <>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4" height="6.5" rx="1.5" />
      <rect x="17" y="14" width="4" height="6.5" rx="1.5" />
    </>
  ),
  // 🤝 Ortak — kesişen iki kare
  kesisim: (
    <>
      <rect x="3" y="5" width="11" height="11" rx="1" />
      <rect x="10" y="8" width="11" height="11" rx="1" />
    </>
  ),
  // ✂️ Final Kurgu — kurgu makası
  makas: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8.2 7.2L20 18M8.2 16.8L20 6" />
    </>
  ),

  // —— v346: düğme ve bilgi satırı simgeleri ——
  yenile: <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" />,
  baglanti: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  kalem: <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3" />,
  // 📷 Kamera — makaralı eski film kamerası
  kamera: (
    <>
      <rect x="3" y="9.5" width="12" height="9" rx="1" />
      <path d="M15 12.5l5-2.5v8l-5-2.5" />
      <circle cx="6.5" cy="5.8" r="2.6" />
      <circle cx="12" cy="5.8" r="2.6" />
    </>
  ),
  konum: (
    <>
      <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  kilit: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2" />
    </>
  ),
  palet: (
    <>
      <path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-.8 2-1.8 0-1.2-1-1.6-1-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z" />
      <path d="M7.5 11h0M9.5 7h0M14 6.5h0M17 9.5h0" strokeWidth="2.2" />
    </>
  ),
  ara: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  cop: <path d="M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6" />,
  dunya: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9M12 3C9.5 5.5 8.3 8.5 8.3 12s1.2 6.5 3.7 9" />
    </>
  ),
  sutun: <path d="M3 9.5L12 4l9 5.5zM5 9.5v8M9.5 9.5v8M14.5 9.5v8M19 9.5v8M3 20.5h18M4 17.5h16" />,
  yazici: (
    <>
      <path d="M7 9V3.5h10V9M5 17H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1" />
      <rect x="7" y="14" width="10" height="6.5" />
    </>
  ),
}

export const SINEMA_IKON_ADLARI = Object.keys(CIZIMLER)

export default function SinemaIkon({ ad, className = 'h-5 w-5', baslik }) {
  const cizim = CIZIMLER[ad]
  if (!cizim) return null
  return (
    <svg
      viewBox="0 0 24 24"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={baslik ? undefined : true}
      role={baslik ? 'img' : undefined}
    >
      {baslik && <title>{baslik}</title>}
      {cizim}
    </svg>
  )
}

// Metnin başındaki emojiyi (veri dizilerindeki 'etiket: "🎬 Film"' gibi) sinemasal simgeye çevirir.
// Eşlemesi olmayan emoji olduğu gibi kalır.
const EMOJI_SIMGE = {
  '🎬📚': 'klaket', '🎬': 'klaket', '📺': 'tv', '📖': 'kitap', '📚': 'kitap', '💬': 'altyazi', '⭐': 'yildiz', '🔄': 'yenile', '🔁': 'yenile',
  '🏆': 'defne', '🎭': 'maske', '🎞️': 'serit', '🎞': 'serit', '💻': 'yayin', '📡': 'yayin', '🖼️': 'cerceve', '🔗': 'baglanti', '📰': 'gazete',
  '✍️': 'kalem', '✏️': 'kalem', '🎟️': 'bilet', '📷': 'kamera', '🎥': 'kamera', '📄': 'senaryo', '📋': 'senaryo', '📓': 'senaryo', '📝': 'senaryo',
  '📔': 'senaryo', '📍': 'konum', '🔒': 'kilit', '🎵': 'nota', '🎧': 'kulaklik', '📅': 'takvim', '⏳': 'takvim', '👥': 'seyirciler', '🗳️': 'oy',
  '🎨': 'palet', '📌': 'storyboard', '🔍': 'ara', '🔎': 'ara', '🎯': 'secim', '🧳': 'valiz', '✈️': 'ucak', '🎤': 'icSes', '💭': 'icSes',
  '🗑️': 'cop', '🌍': 'dunya', '🏛': 'sutun', '🖨️': 'yazici', '🏨': 'yatak', '📢': 'megafon', '📣': 'megafon', '🎪': 'festival', '📸': 'kamera',
  '📊': 'serit', '🍿': 'koltuklar',
}
const EMOJI_ANAHTARLARI = Object.keys(EMOJI_SIMGE).sort((a, b) => b.length - a.length)

export function SimgeliMetin({ metin, className = '-mt-0.5 mr-1 inline h-[1.1em] w-[1.1em]' }) {
  if (typeof metin !== 'string') return metin ?? null
  const bas = metin.trimStart()
  const e = EMOJI_ANAHTARLARI.find((k) => bas.startsWith(k))
  if (!e) return metin
  return (
    <>
      <SinemaIkon ad={EMOJI_SIMGE[e]} className={className} />
      {bas.slice(e.length).trimStart()}
    </>
  )
}
