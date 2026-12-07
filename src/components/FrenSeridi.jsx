import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useFren } from '../utils/fren.js'

// 🛑 Okuma freni şeridi: yöneticiye sarı/kırmızıda, üyelere yalnızca kırmızıda görünür.
function Ic({ kullanici, yonetici }) {
  const { seviye, durum } = useFren()
  if (!kullanici || seviye === 0) return null
  if (!yonetici && seviye < 2) return null
  const renk = seviye === 2 ? 'bg-muhur' : 'bg-gise'
  return (
    <div className={`${renk} px-3 py-1 text-center text-xs text-kagit`}>
      {yonetici ? (
        <Link to="/okuma-freni" className="underline-offset-2 hover:underline">
          {seviye === 2 ? '🛑 Okuma freni KIRMIZI' : '⚠️ Okuma freni SARI'} — bugün {Number(durum?.okuma || 0).toLocaleString('tr-TR')} okuma
          {durum?.otomatik === false && ' (elle)'} · ayrıntı →
        </Link>
      ) : (
        'Site bugün tasarruf modunda: bazı bölümler geçici olarak gizlendi, içerikler biraz gecikmeli yenilenebilir.'
      )}
    </div>
  )
}

export default function FrenSeridi() {
  const { kullanici, profil } = useAuth()
  if (!kullanici) return null
  return <Ic kullanici={kullanici} yonetici={profil?.yonetici === true} />
}
