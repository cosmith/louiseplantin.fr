const menu = document.querySelector('#menu')
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open))
}
menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true'))
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false)
    menu.focus()
  }
})
for (const name of ['click','focusin']) {
  document.addEventListener(name, event => {
    if (!event.target.closest('header')) toggleMenu(false)
  })
}

const gallery = document.querySelector('.gallery')
if (gallery) {
  const links = [...gallery.querySelectorAll('.thumbs a')]
  const dialog = gallery.querySelector('dialog')
  const zoom = gallery.querySelector('#zoom')
  const facing = gallery.querySelector('#facing')
  const big = dialog.querySelector('img')
  const label = zoom.querySelector('img').alt
  let current = 0

  function slide(index) {
    if (!links.length) return
    current = (index + links.length) % links.length
    const active = links[current]
    links.forEach(link => link.removeAttribute('aria-current'))
    active.setAttribute('aria-current', 'true')
    const first = facing && wide.matches ? current - current % 2 : current
    zoom.href = links[first].href
    zoom.querySelector('img').src = links[first].dataset.slide
    zoom.querySelector('img').alt = label + ' — ' + (first + 1)
    big.alt = label + ' — ' + (current + 1)
    if (facing) {
      facing.hidden = !links[first + 1]
      if (!facing.hidden) {
        facing.href = links[first + 1].href
        facing.querySelector('img').src = links[first + 1].dataset.slide
        facing.querySelector('img').alt = label + ' — ' + (first + 2)
      }
    }
    gallery.querySelector('.counter').textContent = (current + 1) + ' / ' + links.length
    if (dialog.open) {
      big.src = active.href
      dialog.querySelector('.original').href = active.href
    }
  }

  links.forEach((link,i) => link.addEventListener('click', event => {
    event.preventDefault()
    slide(i)
  }))
  const enlarge = gallery.closest('.project-feature').querySelector('.enlarge')
  for (const page of [zoom, facing, enlarge].filter(Boolean)) {
    page.addEventListener('click', event => {
      event.preventDefault()
      dialog.showModal()
      if (links.length) slide(links.findIndex(link => link.href === page.href))
      else big.src = zoom.href
    })
  }
  const wide = matchMedia('(min-width:761px)')
  wide.addEventListener('change', () => slide(current))
  function move(delta) {
    if (facing && wide.matches && !dialog.open) {
      const spreads = Math.ceil(links.length / 2)
      slide(2 * ((Math.floor(current / 2) + delta + spreads) % spreads))
    } else slide(current + delta)
  }
  dialog.querySelector('.close').addEventListener('click', () => dialog.close())
  for (const arrow of gallery.querySelectorAll('[data-step]')) {
    arrow.addEventListener('click', () => move(Number(arrow.dataset.step)))
  }
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowLeft') move(-1)
    if (event.key === 'ArrowRight') move(1)
  })
  let start
  gallery.addEventListener('touchstart', event => {
    start = event.touches.length === 1 && event.touches[0]
  }, { passive: true })
  gallery.addEventListener('touchend', event => {
    if (!start) return
    const dx = event.changedTouches[0].clientX - start.clientX
    const dy = event.changedTouches[0].clientY - start.clientY
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5)) move(-Math.sign(dx))
    start = null
  })
}

const form = document.querySelector('.contact form')
if (form) {
  if (document.body.classList.contains('preview')) form.querySelector('button').disabled = true
  const status = form.querySelector('[role=status]')
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true
    status.textContent = 'Envoi en cours…'
    try {
      const result = await fetch(form.action, {
        method: 'POST', headers: { Accept: 'application/json' },
        body: new URLSearchParams(new FormData(form)),
      })
      const data = await result.json()
      if (result.ok && data.ok) {
        form.reset()
        status.textContent = status.dataset.success
      } else {
        status.textContent = data.error
      }
    } catch {
      status.textContent = 'L’envoi a échoué. Vérifiez votre connexion ou contactez-moi par email.'
    } finally {
      button.disabled = false
    }
  })
}
