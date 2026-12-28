// The page works without this file. It adds the block that moves out of the way, folded answers on a phone, and the number to try.
'use strict'
document.documentElement.classList.add('script')

// An e-mail address stands in the page in two parts, so that simple programs that collect addresses do not find it.
for (const a of document.querySelectorAll('a[data-user]')) {
  const address = a.dataset.user + String.fromCharCode(64) + a.dataset.host, shown = a.parentElement.querySelector('.mail')
  a.href = 'mailto:' + address
  if (shown) { shown.textContent = address; shown.dir = 'ltr' }
}

// On a phone the answers for developers open when their sentence is tapped. A link to one of them opens it, too.
{
  const special = [...document.querySelectorAll('article.special')]
  const open = (a, yes) => { a.classList.toggle('open', yes); a.querySelector('button').setAttribute('aria-expanded', yes) }
  for (const a of special) {
    const button = document.createElement('button')
    button.type = 'button'
    button.append(...a.querySelector('h3').childNodes)
    a.querySelector('h3').append(button)
    a.classList.add('fold')
    open(a, false)
    button.addEventListener('click', () => open(a, !a.classList.contains('open')))
  }
  // On a wide window everything is open, so the button is only a heading there.
  const wide = matchMedia('(min-width: 62rem)')
  const fit = () => special.forEach(a => { a.querySelector('button').disabled = wide.matches; if (wide.matches) open(a, true) })
  const asked = () => {
    const a = special.find(x => '#' + x.id === location.hash)
    if (a) { open(a, true); a.scrollIntoView() }
  }
  fit()
  wide.addEventListener('change', fit)
  addEventListener('hashchange', asked)
  document.querySelectorAll('#sentences a').forEach(l => l.addEventListener('click', () => { if (l.hash === location.hash) setTimeout(asked) }))
  asked()
}

// The sentence that is being read is marked in the list, and the block in its heading moves aside.
{
  const links = new Map([...document.querySelectorAll('#sentences a')].map(a => [a.hash.slice(1), a]))
  const seen = new IntersectionObserver(all => all.forEach(e => { if (e.isIntersecting) e.target.classList.add('clear') }), { rootMargin: '0px 0px -25% 0px' })
  const read = new IntersectionObserver(all => all.forEach(e => {
    if (e.isIntersecting) links.get(e.target.id).setAttribute('aria-current', 'true'); else links.get(e.target.id).removeAttribute('aria-current')
  }), { rootMargin: '-50% 0px -49.9% 0px' })
  document.querySelectorAll('article').forEach(a => { seen.observe(a.querySelector('h3')); read.observe(a) })
}

// The rule for the tenth digit, as in https://github.com/Mabdelbaky1-lab/saudi-vat-check
{
  const WEIGHTS = [3, 5, 7, 13, 17, 19, 23, 29, 31, 1]
  const SAMPLES = ['300000000000003', '300012345600003', '300123456700003', '310000000000003', '310098765400003', '310122393500003',
    '310123456700003', '311111111100003', '311111111101113', '311111111110013', '311111111111113', '312345678912343', '399999999800003', '399999999900003']
  const reason = n => {
    if (n.length !== 15) return 'length'
    if (n[0] !== '3' || n[14] !== '3') return 'start_end'
    if (SAMPLES.includes(n)) return 'sample'
    const left = WEIGHTS.reduce((sum, w, i) => sum + w * n[i], 0) % 11
    return n[9] === '0' && left < 2 ? 'zero' : left ? 'check_digit' : 'matches'
  }
  const place = document.getElementById('vat'), say = JSON.parse(place.dataset.words), verdict = document.getElementById('vat-verdict')
  const old = place.querySelector('.typed'), input = document.createElement('input')
  Object.assign(input, { type: 'text', inputMode: 'numeric', autocomplete: 'off', spellcheck: false, value: old.textContent, className: 'number typed', dir: 'ltr', maxLength: 24 })
  input.setAttribute('aria-labelledby', 'vat-typed')
  input.setAttribute('aria-describedby', 'vat-verdict')
  const RIGHT = '300000699600003', button = document.createElement('button')
  const judge = () => {
    // Arabic and Persian digits count too: the last four bits of their codes are the digit.
    const n = input.value.replace(/[٠-٩۰-۹]/g, d => d.charCodeAt(0) % 16).replace(/\D/g, ''), why = reason(n)
    verdict.className = 'verdict ' + ({ matches: 'good', check_digit: 'bad', start_end: 'bad' }[why] || 'open')
    verdict.textContent = say[why].replace('{n}', n.length)
    button.textContent = n === RIGHT ? place.dataset.wrong : place.dataset.right
  }
  // One press corrects the number, the next one puts another wrong digit into it. It is always noticed.
  button.type = 'button'
  button.addEventListener('click', () => {
    if (input.value !== RIGHT) input.value = RIGHT
    else {
      const at = 1 + Math.floor(Math.random() * 8), digit = (+RIGHT[at] + 1 + Math.floor(Math.random() * 9)) % 10
      input.value = RIGHT.slice(0, at) + digit + RIGHT.slice(at + 1)
    }
    judge()
  })
  input.addEventListener('input', judge)
  old.replaceWith(input)
  verdict.after(button)
  judge()
}
