// Лёгкое конфетти без сторонних библиотек: временный <canvas> поверх страницы, ~2,5 секунды.
// Если в системе включено «уменьшить движение», ничего не показываем.

const COLORS = ['#1e9fe0', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#facc15']

export function fireConfetti({ big = false } = {}) {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9999 })
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  const dpr = window.devicePixelRatio || 1
  const W = window.innerWidth
  const H = window.innerHeight
  canvas.width = W * dpr
  canvas.height = H * dpr
  ctx.scale(dpr, dpr)

  const count = big ? 260 : 130
  // big — два залпа из нижних углов, обычное — один залп из центра снизу.
  const origins = big ? [{ x: 0.1, dir: 1 }, { x: 0.9, dir: -1 }] : [{ x: 0.5, dir: 0 }]
  const parts = []
  for (let n = 0; n < count; n++) {
    const o = origins[n % origins.length]
    const angle = o.dir === 0 ? -Math.PI / 2 + (Math.random() - 0.5) * 1.2 : -Math.PI / 2 + o.dir * (0.25 + Math.random() * 0.5)
    const speed = (big ? 13 : 11) + Math.random() * 7
    parts.push({
      x: o.x * W,
      y: H + 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      round: Math.random() < 0.3,
    })
  }

  const DURATION = big ? 3200 : 2500
  const start = performance.now()
  function frame(now) {
    const t = now - start
    ctx.clearRect(0, 0, W, H)
    const fade = t > DURATION - 600 ? Math.max(0, (DURATION - t) / 600) : 1
    for (const p of parts) {
      p.vy += 0.32
      p.vx *= 0.99
      p.vy *= 0.99
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.save()
      ctx.globalAlpha = fade
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = p.color
      if (p.round) {
        ctx.beginPath()
        ctx.arc(0, 0, p.h / 2 + 1, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1)
      }
      ctx.restore()
    }
    if (t < DURATION) requestAnimationFrame(frame)
    else canvas.remove()
  }
  requestAnimationFrame(frame)
}
