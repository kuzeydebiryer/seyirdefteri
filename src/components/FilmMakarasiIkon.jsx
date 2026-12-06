// 🎞️ Ölçütlü puanın sinematik simgesi: film makarası + akan şerit (currentColor ile boyanır).
export default function FilmMakarasiIkon({ className = 'h-4 w-4', baslik }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden={baslik ? undefined : true} role={baslik ? 'img' : undefined}>
      {baslik && <title>{baslik}</title>}
      <circle cx="10" cy="10" r="8" />
      <circle cx="10" cy="10" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="10" cy="5.3" r="1.7" />
      <circle cx="14.5" cy="8.6" r="1.7" />
      <circle cx="12.8" cy="13.9" r="1.7" />
      <circle cx="7.2" cy="13.9" r="1.7" />
      <circle cx="5.5" cy="8.6" r="1.7" />
      <path d="M14 17.2 L21.5 20.5 M15.4 19.6 L21 22" />
    </svg>
  )
}
