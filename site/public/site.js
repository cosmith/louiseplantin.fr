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
  const viewer = dialog.querySelector('.viewer')
  const reset = dialog.querySelector('[data-scale="0"]')
  const pointers = new Map()
  let scale = 1, x = 0, y = 0

  // Limiter le déplacement aux dimensions réelles du dessin dans le cadre.
  function renderZoom() {
    const w = viewer.clientWidth, h = viewer.clientHeight
    const fit = Math.min(w / big.naturalWidth, h / big.naturalHeight)
    if (!Number.isFinite(fit)) return
    const dx = Math.max(0, (big.naturalWidth * fit * scale - w) / 2)
    const dy = Math.max(0, (big.naturalHeight * fit * scale - h) / 2)
    x = Math.max(-dx, Math.min(dx, x))
    y = Math.max(-dy, Math.min(dy, y))
    big.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
    viewer.classList.toggle('magnified', scale > 1)
    reset.textContent = Math.round(scale * 100) + ' %'
    dialog.querySelector('[data-scale="-1"]').disabled = scale === 1
    dialog.querySelector('[data-scale="1"]').disabled = scale === 5
  }
  function setZoom(value, px = 0, py = 0) {
    const next = Math.max(1, Math.min(5, value))
    x = px + (x - px) * next / scale
    y = py + (y - py) * next / scale
    scale = next
    renderZoom()
  }
  function showImage(src) {
    big.src = src
    x = y = 0
    setZoom(1)
  }
  big.addEventListener('load', renderZoom)
  window.addEventListener('resize', () => { if (dialog.open) renderZoom() })
  for (const button of dialog.querySelectorAll('[data-scale]')) {
    const step = Number(button.dataset.scale)
    button.addEventListener('click', () => setZoom(step ? scale + step * .5 : 1))
  }
  const point = event => {
    const frame = viewer.getBoundingClientRect()
    return { x:event.clientX - frame.left - frame.width/2, y:event.clientY - frame.top - frame.height/2 }
  }
  let tap
  viewer.addEventListener('pointerdown', event => {
    viewer.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, point(event))
    tap = pointers.size === 1 ? point(event) : null
  })
  viewer.addEventListener('pointerup', event => {
    const p = point(event)
    if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) < 6) setZoom(scale > 1 ? 1 : 2.5, p.x, p.y)
    tap = null
  })
  viewer.addEventListener('pointermove', event => {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const p = point(event)
    pointers.set(event.pointerId, p)
    if (pointers.size === 1 && scale > 1) {
      x += p.x - prev.x
      y += p.y - prev.y
      renderZoom()
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find(o => o !== p)
      const distance = a => Math.hypot(a.x - other.x, a.y - other.y)
      if (distance(prev) > 0) setZoom(scale * distance(p) / distance(prev), other.x, other.y)
    }
  })
  viewer.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId))

  function slide(index) {
    if (!links.length) return
    current = (index + links.length) % links.length
    const active = links[current]
    links.forEach(link => link.removeAttribute('aria-current'))
    active.setAttribute('aria-current', 'true')
    const first = facing && wide.matches ? current - current % 2 : current
    zoom.href = links[first].href
    zoom.querySelector('img').src = links[first].href
    zoom.querySelector('img').alt = label + ' — ' + (first + 1)
    big.alt = label + ' — ' + (current + 1)
    if (facing) {
      facing.hidden = !links[first + 1]
      if (!facing.hidden) {
        facing.href = links[first + 1].href
        facing.querySelector('img').src = links[first + 1].href
        facing.querySelector('img').alt = label + ' — ' + (first + 2)
      }
    }
    gallery.querySelector('.counter').textContent = (current + 1) + ' / ' + links.length
    if (dialog.open) showImage(active.href)
  }

  links.forEach((link,i) => link.addEventListener('click', event => {
    event.preventDefault()
    slide(i)
  }))
  const enlarge = gallery.closest('.project-feature').querySelector('.enlarge')
  for (const page of [zoom, facing, enlarge, gallery.querySelector('.expand')].filter(Boolean)) {
    page.addEventListener('click', event => {
      event.preventDefault()
      dialog.showModal()
      if (links.length) slide(page === facing || page === zoom ? links.findIndex(link => link.href === page.href) : current)
      else showImage(zoom.href)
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
    start = (!dialog.open || scale === 1) && event.touches.length === 1 && event.touches[0]
  }, { passive: true })
  gallery.addEventListener('touchend', event => {
    if (!start || (dialog.open && scale > 1)) return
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
