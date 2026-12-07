import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { gorunenAdGetir } from '../utils/gorunenAd.js'
import { useTema } from '../context/TemaContext.jsx'
import { bildirimDurumu, bildirimleriEtkinlestir, bildirimleriKapat } from '../utils/bildirim.js'
import BildirimZili from './BildirimZili.jsx'
import TiyatroMaskeleriIkon from './ikonlar/TiyatroMaskeleriIkon.jsx'
import SinemaIkon from './SinemaIkon.jsx'
import OscarHeykelIkon from './ikonlar/OscarHeykelIkon.jsx'
import Avatar from './Avatar.jsx'
import Logo from './Logo.jsx'

// Kişiler profile, Etkinlikler Topluluklar sayfasına taşındı. Yönetmenler
// artık Oyuncular sayfasının içinde (ayrı menü maddesi değil). Akış,
// anasayfadaki "Yeni Güncelerde Tümünü Gör" linkiyle hâlâ erişilebiliyor
// (kendi rotası duruyor), sadece üst menüden kaldırıldı — menü kalabalığını
// azaltmak için. Oyunlar da aynı mantıkla menüden kalktı: film oyunları
// Film sayfasına, kitap alıntı oyunu Kitap sayfasına taşındı (kendi rotası
// ve /oyunlar hub sayfası hâlâ duruyor, sadece üst menüde değil).
const LINKLER = [
  { yol: '/filmler', etiket: 'Film', ikon: 'klaket' },
  { yol: '/diziler', etiket: 'Dizi', ikon: 'tv' },
  { yol: '/platformlar', etiket: 'Platformlar', ikon: 'yayin' },
  { yol: '/oyuncular', etiket: 'Oyuncu', ikon: 'maske' },
  { yol: '/odul-toreni', etiket: 'Ödüller', ikon: 'defne' },
  { yol: '/festival', etiket: 'Festival', ikon: 'festival' },
  { yol: '/kitaplar', etiket: 'Kitap', ikon: 'kitap' },
  { yol: '/yazilar', etiket: 'Yazı', ikon: 'daktilo' },
  { yol: '/gezi', etiket: 'Gezi', ikon: 'valiz' },
  { yol: '/etkinlik-dunyasi', etiket: 'Etkinlik', ikon: 'bilet' },
  { yol: '/seyir-panosu', etiket: 'Seyir Panosu', ikon: 'storyboard' },
]
const TOPLULUK_LINKLERI = [{ yol: '/topluluklar', etiket: 'Topluluk', ikon: 'seyirciler' }]

export default function Nav() {
  const { kullanici, profil, cikisYap } = useAuth()
  const { tema, temaDegistir } = useTema()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuAcik, setMenuAcik] = useState(false)
  const [bildirimIzni, setBildirimIzni] = useState('default')
  const [bildirimDestekli, setBildirimDestekli] = useState(false)
  const [bildirimIsleniyor, setBildirimIsleniyor] = useState(false)

  // Kullanıcılardan gelen tekrarlayan şikayet: kitap/film/dizi gibi birçok
  // sayfada geri gidecek bir yol yok. Çoğu kullanıcı uygulamayı ana ekrana
  // eklenmiş PWA olarak veya tarayıcı çubuğunun gizlendiği bir görünümde
  // kullanıyor — tarayıcının kendi geri tuşu her zaman elle erişilebilir
  // değil. Her sayfaya ayrı ayrı eklemek yerine TEK bir yerde, genel
  // başlıkta çözüyoruz — böylece yeni eklenen her sayfa otomatik kapsanmış
  // olur. history.state.idx > 0 kontrolü: BrowserRouter kullanıyoruz (bkz.
  // main.jsx), bu yüzden uygulama içinde en az bir adım geçmiş var mı diye
  // güvenle bakabiliyoruz — yoksa (ör. paylaşılan bir linkle direkt
  // girilmişse) navigate(-1) uygulamanın dışına/boş sayfaya çıkarabilirdi,
  // o durumda ana sayfaya dönüyoruz.
  function geriGit() {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1)
    } else {
      navigate('/')
    }
  }

  useEffect(() => {
    bildirimDurumu().then(({ destekleniyor, izin }) => {
      setBildirimDestekli(destekleniyor)
      setBildirimIzni(izin)
    })
  }, [])

  async function bildirimDegistir() {
    if (!kullanici || bildirimIsleniyor) return
    setBildirimIsleniyor(true)
    try {
      if (bildirimIzni === 'granted') {
        await bildirimleriKapat(kullanici)
        setBildirimIzni('default')
      } else {
        await bildirimleriEtkinlestir(kullanici)
        setBildirimIzni('granted')
      }
    } catch (e) {
      window.alert(e.message)
    } finally {
      setBildirimIsleniyor(false)
    }
  }

  async function cikis() {
    setMenuAcik(false)
    await cikisYap()
    navigate('/giris')
  }

  const linkSinifi = ({ isActive }) => (isActive ? 'text-muhur' : 'text-kraft hover:text-murekkep')

  return (
    <header className="border-b border-cizgi">
      <div className="mx-auto flex max-w-3xl items-center px-4 py-4">
        {location.pathname !== '/' && (
          <button
            onClick={geriGit}
            className="sm:hidden mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-lg text-murekkep"
            aria-label="Geri"
          >
            ←
          </button>
        )}
        <Link to="/" onClick={() => setMenuAcik(false)} className="shrink-0" aria-label="Anasayfa">
          <Logo sadeceIkon boyut={34} />
        </Link>

        <span className="ml-2.5 font-baslik text-lg text-murekkep sm:hidden">Seyirdefteri</span>

        {kullanici ? (
          <div className="ml-auto flex items-center">
            {/* Masaüstü menüsü */}
            <nav className="hidden sm:flex items-center gap-x-5 font-govde text-sm">
              {[...LINKLER, ...TOPLULUK_LINKLERI].map((l) => (
                <NavLink key={l.yol} to={l.yol} className={linkSinifi}>
                  {l.etiket}
                </NavLink>
              ))}
              <NavLink to={`/profil/${kullanici.uid}`} className={linkSinifi}>
                <span className="flex items-center gap-2">
                  <Avatar adSoyad={gorunenAdGetir(profil)} avatarUrl={profil?.avatarUrl} boyut="h-6 w-6" />
                  {profil?.kullaniciAdi || 'Profil'}
                </span>
              </NavLink>
              <BildirimZili />
              {bildirimDestekli && bildirimIzni !== 'denied' && (
                <button
                  onClick={bildirimDegistir}
                  disabled={bildirimIsleniyor}
                  className="text-kraft hover:text-murekkep disabled:opacity-40"
                  title={bildirimIzni === 'granted' ? 'Push bildirimlerini kapat' : 'Push bildirimlerini aç'}
                  aria-label={bildirimIzni === 'granted' ? 'Push bildirimlerini kapat' : 'Push bildirimlerini aç'}
                >
                  <SinemaIkon ad={bildirimIzni === 'granted' ? 'zil' : 'zilKapali'} className="h-5 w-5" />
                </button>
              )}
              <button onClick={temaDegistir} className="text-kraft hover:text-murekkep" title={tema === 'koyu' ? 'Aydınlık moda geç' : 'Karanlık moda geç'} aria-label={tema === 'koyu' ? 'Aydınlık moda geç' : 'Karanlık moda geç'}>
                <TiyatroMaskeleriIkon tema={tema} boyut={28} />
              </button>
              <button onClick={cikis} className="text-kraft hover:text-murekkep">
                Çıkış
              </button>
            </nav>

            {/* Mobilde hamburger düğmesi */}
            <div className="sm:hidden flex h-9 w-9 items-center justify-center">
              <BildirimZili />
            </div>
            <button
              onClick={temaDegistir}
              className="sm:hidden flex h-9 w-9 items-center justify-center rounded-sm text-murekkep"
              aria-label={tema === 'koyu' ? 'Aydınlık moda geç' : 'Karanlık moda geç'}
            >
              <TiyatroMaskeleriIkon tema={tema} boyut={28} />
            </button>
            <button
              onClick={() => setMenuAcik((a) => !a)}
              className="sm:hidden flex h-9 w-9 items-center justify-center rounded-sm text-murekkep"
              aria-label="Menü"
            >
              {menuAcik ? '✕' : '☰'}
            </button>
          </div>
        ) : (
          <nav className="ml-auto flex items-center gap-4 font-govde text-sm">
            <button onClick={temaDegistir} className="text-kraft hover:text-murekkep" title={tema === 'koyu' ? 'Aydınlık moda geç' : 'Karanlık moda geç'} aria-label={tema === 'koyu' ? 'Aydınlık moda geç' : 'Karanlık moda geç'}>
              <TiyatroMaskeleriIkon tema={tema} boyut={28} />
            </button>
            <NavLink to="/giris" className="text-kraft hover:text-murekkep">
              Giriş
            </NavLink>
            <NavLink to="/kayit" className="rounded-sm bg-muhur px-3 py-1.5 text-kagit">
              Katıl
            </NavLink>
          </nav>
        )}
      </div>
      <div className="defter-cizgi" />

      {/* Mobil açılır menü — tam ekran overlay: sayfayı itmek yerine üzerine biner,
          piksel hesabına bağlı kalmamak için kendi başlık satırını taşıyor. */}
      {kullanici && menuAcik && (
        <nav className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-kagit font-govde text-sm sm:hidden">
          <div className="flex items-center justify-between border-b border-cizgi px-4 py-4">
            <Logo sadeceIkon boyut={34} />
            <button
              onClick={() => setMenuAcik(false)}
              className="flex h-9 w-9 items-center justify-center rounded-sm text-murekkep"
              aria-label="Menüyü kapat"
            >
              ✕
            </button>
          </div>

          <div className="px-4 py-3">
            <NavLink
              to={`/profil/${kullanici.uid}`}
              onClick={() => setMenuAcik(false)}
              className={({ isActive }) => `flex items-center gap-2 rounded-sm px-2 py-2.5 ${isActive ? 'text-muhur' : 'text-murekkep'}`}
            >
              <Avatar adSoyad={gorunenAdGetir(profil)} avatarUrl={profil?.avatarUrl} boyut="h-7 w-7" />
              <span className="font-medium">{profil?.kullaniciAdi || 'Profil'}</span>
            </NavLink>

            <NavLink
              to="/basvurular"
              onClick={() => setMenuAcik(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-sm px-2 py-2 ${isActive ? 'text-muhur' : 'text-kraft'}`}
            >
              <span className="w-5 text-center"><SinemaIkon ad="zarf" className="h-[18px] w-[18px]" /></span>
              Üyelik Başvuruları
            </NavLink>

            {profil?.yonetici === true && (
              <NavLink
                to="/okuma-freni"
                onClick={() => setMenuAcik(false)}
                className={({ isActive }) => `flex items-center gap-3 rounded-sm px-2 py-2 ${isActive ? 'text-muhur' : 'text-kraft'}`}
              >
                <span className="w-5 text-center"><SinemaIkon ad="kilit" className="h-[18px] w-[18px]" /></span>
                Okuma Freni
              </NavLink>
            )}

            <div className="defter-cizgi my-1" />

            {LINKLER.map((l) => (
              <NavLink
                key={l.yol}
                to={l.yol}
                onClick={() => setMenuAcik(false)}
                className={({ isActive }) => `flex items-center gap-3 rounded-sm px-2 py-2 ${isActive ? 'text-muhur' : 'text-kraft'}`}
              >
                <span className="w-5 text-center">{l.yol === '/oscar' ? <OscarHeykelIkon boyut={16} className="inline-block" /> : <SinemaIkon ad={l.ikon} className="h-[18px] w-[18px]" />}</span>
                {l.etiket}
              </NavLink>
            ))}

            <div className="defter-cizgi my-1" />

            {TOPLULUK_LINKLERI.map((l) => (
              <NavLink
                key={l.yol}
                to={l.yol}
                onClick={() => setMenuAcik(false)}
                className={({ isActive }) => `flex items-center gap-3 rounded-sm px-2 py-2 ${isActive ? 'text-muhur' : 'text-kraft'}`}
              >
                <span className="w-5 text-center">{l.yol === '/oscar' ? <OscarHeykelIkon boyut={16} className="inline-block" /> : <SinemaIkon ad={l.ikon} className="h-[18px] w-[18px]" />}</span>
                {l.etiket}
              </NavLink>
            ))}

            <div className="defter-cizgi my-1" />

            {bildirimDestekli && bildirimIzni !== 'denied' && (
              <button
                onClick={bildirimDegistir}
                disabled={bildirimIsleniyor}
                className="flex w-full items-center gap-3 rounded-sm px-2 py-2 text-left text-kraft disabled:opacity-40"
              >
                <span className="w-5 text-center"><SinemaIkon ad={bildirimIzni === 'granted' ? 'zil' : 'zilKapali'} className="h-[18px] w-[18px]" /></span>
                {bildirimIzni === 'granted' ? 'Push Bildirimlerini Kapat' : 'Push Bildirimlerini Aç'}
              </button>
            )}

            <button onClick={temaDegistir} className="flex w-full items-center gap-3 rounded-sm px-2 py-2 text-left text-kraft">
              <span className="w-7 text-center"><TiyatroMaskeleriIkon tema={tema} boyut={24} className="inline-block" /></span>
              {tema === 'koyu' ? 'Aydınlık Mod' : 'Karanlık Mod'}
            </button>

            <div className="defter-cizgi my-1" />

            <button onClick={cikis} className="w-full rounded-sm px-2 py-2.5 text-left text-kraft/70">
              Çıkış
            </button>
          </div>
        </nav>
      )}
    </header>
  )
}
