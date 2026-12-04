// 📋 Dışarıdan (Gemini, ChatGPT, web sayfası, Word…) kopyalanan metni yapıştırırken
// paragrafları korur. Site paragrafları "boş satır" (\n\n) ile ayırıyor; oysa birçok
// kaynaktan kopyalanan metin paragraf arasında tek satır sonu, \r\n ya da Unicode paragraf
// ayırıcı (U+2029) ile geliyor → hepsi tek blok görünüyordu.
// Ayrıca Markdown işaretleri (**kalın**, ## başlık, - madde) sitenin biçimine çevrilir.

function htmldenMetne(html) {
  const div = document.createElement('div')
  div.innerHTML = html
  div.querySelectorAll('script,style').forEach((e) => e.remove())
  const parcalar = []
  const gez = (dugum) => {
    for (const c of dugum.childNodes) {
      if (c.nodeType === 3) {
        parcalar.push(c.textContent.replace(/\s+/g, ' '))
        continue
      }
      if (c.nodeType !== 1) continue
      const ad = c.tagName
      if (ad === 'BR') {
        parcalar.push('\n')
        continue
      }
      const blok = /^(P|DIV|H[1-6]|LI|BLOCKQUOTE|SECTION|ARTICLE|TR|PRE)$/.test(ad)
      if (blok) parcalar.push('\n\n')
      if (/^H[1-6]$/.test(ad)) parcalar.push('# ')
      else if (ad === 'LI') parcalar.push('• ')
      else if (ad === 'BLOCKQUOTE') parcalar.push('> ')
      gez(c)
      if (blok) parcalar.push('\n\n')
    }
  }
  gez(div)
  return parcalar.join('')
}

export function metniDuzenle(ham) {
  let m = String(ham || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2028\u2029]/g, '\n\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
  // Markdown → site biçimi
  m = m
    .replace(/^#{1,6}\s+/gm, '# ')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/^---+$/gm, '')
  // Hiç boş satır yoksa ve birden çok satır varsa: her satır bir paragraftır.
  if (!/\n\s*\n/.test(m) && /\n/.test(m.trim())) m = m.replace(/\n+/g, '\n\n')
  // Madde işaretli satırlar ard arda kalsın (aralarına boş satır girmesin)
  m = m.replace(/\n\n(?=• )/g, (s, i) => (/(^|\n)• [^\n]*$/.test(m.slice(0, i)) ? '\n' : s))
  return m.replace(/\n{3,}/g, '\n\n').trim()
}

// <textarea onPaste={(e) => yapistirDuzenli(e, deger, setDeger)}> — imlecin olduğu yere ekler.
export function yapistirDuzenli(e, deger, setDeger) {
  const html = e.clipboardData?.getData('text/html')
  const duz = e.clipboardData?.getData('text/plain')
  if (!html && !duz) return
  let metin = duz || ''
  // Düz metinde paragraf ayrımı kaybolmuşsa HTML sürümünden çıkar
  if (html && !/\n\s*\n/.test(metin)) {
    try {
      metin = htmldenMetne(html)
    } catch {
      /* düz metinle devam */
    }
  }
  const duzenli = metniDuzenle(metin)
  if (!duzenli) return
  e.preventDefault()
  const ta = e.target
  const bas = ta.selectionStart ?? deger.length
  const son = ta.selectionEnd ?? deger.length
  const once = deger.slice(0, bas)
  const ayirici = once && !once.endsWith('\n\n') && duzenli.includes('\n\n') ? (once.endsWith('\n') ? '\n' : '\n\n') : ''
  const yeni = once + ayirici + duzenli + deger.slice(son)
  setDeger(yeni)
  const imlec = (once + ayirici + duzenli).length
  requestAnimationFrame(() => {
    try {
      ta.setSelectionRange(imlec, imlec)
    } catch {
      /* sessizce geç */
    }
  })
}
