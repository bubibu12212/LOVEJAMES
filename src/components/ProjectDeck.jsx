import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buildingSpots } from '../world'
import { ProjectModal } from './Overlay'

// Daftar project dalam bentuk tumpukan kartu yang bisa di-swipe, untuk pengunjung yang
// tidak ingin bermain di taman 3D. Data diambil dari `stations` (src/data.js) lewat buildingSpots,
// jadi project baru otomatis muncul di sini dan sebagai gedung di taman.

const projects = buildingSpots
const N = projects.length
const DEPTH = 3 // jumlah kartu yang terlihat di belakang kartu depan
const FLY_MS = 320
const pad = (n) => String(n).padStart(2, '0')
const wrap = (i) => ((i % N) + N) % N

function Cover({ p }) {
  const img = p.images?.[0]
  if (img) return <img src={img} alt="" draggable={false} loading="lazy" />
  // tanpa screenshot: sampul grafis dari warna aksen project
  return (
    <div className="dk-cover-art" aria-hidden>
      <span className="dk-cover-ring" />
      <span className="dk-cover-ring r2" />
      <b className="display">{p.title.split(/[\s—-]+/)[0]}</b>
      <span className="mono">{p.tech.slice(0, 3).join(' · ')}</span>
    </div>
  )
}

function Card({ p, depth, onOpen, dragRef, leaving }) {
  const front = depth === 0
  const extra = p.tech.length - 4
  return (
    <article
      ref={front ? dragRef : undefined}
      className={`dk-card ${front ? 'front' : ''} ${leaving ? `leave-${leaving}` : ''}`}
      style={{ '--accent': p.accent, '--depth': depth, zIndex: DEPTH + 1 - depth }}
      aria-hidden={!front}
    >
      <div className="dk-cover">
        <Cover p={p} />
        <span className="dk-no mono">{pad(p.index + 1)} / {pad(N)}</span>
        {p.images?.length > 1 && <span className="dk-shots mono">{p.images.length} shots</span>}
      </div>
      <div className="dk-body">
        <p className="dk-cat mono">{p.category}</p>
        <h3 className="display">{p.title}</h3>
        <p className="dk-desc">{p.desc}</p>
        <ul className="dk-tags">
          {p.tech.slice(0, 4).map((t) => <li key={t}>{t}</li>)}
          {extra > 0 && <li className="more">+{extra}</li>}
        </ul>
        <div className="dk-actions">
          <button className="btn red" tabIndex={front ? 0 : -1} onClick={() => onOpen(p)}>View details →</button>
          {p.link && (
            <a className="btn ghost" tabIndex={front ? 0 : -1} href={p.link} target="_blank" rel="noreferrer">GitHub ↗</a>
          )}
        </div>
      </div>
    </article>
  )
}

export default function ProjectDeck() {
  const [top, setTop] = useState(0)
  const [leaving, setLeaving] = useState(null) // 'left' | 'right' saat kartu depan terbang keluar
  const [entering, setEntering] = useState(false) // kartu sebelumnya masuk kembali
  const [open, setOpen] = useState(null)
  const [shown, setShown] = useState(false)
  const section = useRef()
  const card = useRef()
  const drag = useRef(null)
  const busy = useRef(false)

  const next = useCallback((dir = 'left') => {
    if (busy.current) return
    busy.current = true
    setLeaving(dir)
    setTimeout(() => {
      setLeaving(null)
      setTop((t) => wrap(t + 1))
      busy.current = false
    }, FLY_MS)
  }, [])

  const prev = useCallback(() => {
    if (busy.current) return
    busy.current = true
    setTop((t) => wrap(t - 1))
    setEntering(true)
    setTimeout(() => { setEntering(false); busy.current = false }, FLY_MS)
  }, [])

  const goTo = useCallback((i) => {
    if (busy.current || i === top) return
    setTop(i)
  }, [top])

  // muncul pelan saat section terlihat
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect() } }, { threshold: 0.2 })
    io.observe(section.current)
    return () => io.disconnect()
  }, [])

  // panah kiri/kanan saat section ini terlihat (bukan saat sedang jalan-jalan di taman)
  useEffect(() => {
    const key = (e) => {
      if (open || document.body.classList.contains('locked')) return
      const r = section.current.getBoundingClientRect()
      if (r.top > window.innerHeight * 0.6 || r.bottom < window.innerHeight * 0.4) return
      if (e.key === 'ArrowRight') { e.preventDefault(); next('left') }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, next, prev])

  // kunci scroll halaman saat jendela detail terbuka
  useEffect(() => {
    if (!open) return
    document.body.classList.add('locked')
    return () => document.body.classList.remove('locked')
  }, [open])

  // geser kartu depan dengan jari / mouse
  const onDown = (e) => {
    if (busy.current || e.button > 0 || e.target.closest('a, button')) return
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, active: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const d = drag.current
    if (!d) return
    d.dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.active) {
      // gerakan vertikal = scroll halaman, bukan swipe
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(d.dx)) { drag.current = null; return }
      if (Math.abs(d.dx) < 6) return
      d.active = true
      card.current?.classList.add('dragging')
    }
    card.current?.style.setProperty('--dx', `${d.dx}px`)
    card.current?.style.setProperty('--rot', `${d.dx * 0.05}deg`)
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    const el = card.current
    if (!d || !el) return
    el.classList.remove('dragging')
    const speed = Math.abs(d.dx) / Math.max(1, performance.now() - d.t)
    const out = d.active && (Math.abs(d.dx) > el.offsetWidth * 0.28 || speed > 0.6)
    if (out) {
      next(d.dx < 0 ? 'left' : 'right')
    } else {
      el.style.removeProperty('--dx')
      el.style.removeProperty('--rot')
    }
  }

  const stack = Array.from({ length: Math.min(DEPTH + 1, N) }, (_, d) => projects[wrap(top + d)])
  const current = projects[top]

  return (
    <section className={`deck-section ${shown ? 'in' : ''}`} id="project-list" ref={section}>
      <div className="grid-lines" aria-hidden><i /><i /><i /></div>
      <div className="deck-intro">
        <p className="eyebrow"><span className="rule" /> All projects <span className="jp">· 作品一覧</span></p>
        <h2 className="display">Rather just<br />browse<span className="dot-red">?</span></h2>
        <p className="lead">No game needed. Swipe through every project I have built, then open any card for the full story, tech stack and screenshots.</p>
        <ol className="deck-list">
          {projects.map((p, i) => (
            <li key={p.id}>
              <button className={i === top ? 'on' : ''} style={{ '--accent': p.accent }} onClick={() => goTo(i)}>
                <span className="mono">{pad(i + 1)}</span>{p.title}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="deck-wrap">
        <div
          className={`deck ${entering ? 'entering' : ''}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          aria-roledescription="carousel"
          aria-label={`Project ${top + 1} of ${N}: ${current.title}`}
        >
          {stack.map((p, d) => (
            <Card key={p.id} p={p} depth={d} onOpen={setOpen} dragRef={card} leaving={d === 0 ? leaving : null} />
          )).reverse()}
        </div>

        <div className="deck-ctrl">
          <button className="deck-arrow" onClick={prev} aria-label="Previous project">←</button>
          <div className="deck-dots" role="tablist">
            {projects.map((p, i) => (
              <button key={p.id} className={i === top ? 'on' : ''} style={{ '--accent': p.accent }} onClick={() => goTo(i)} aria-label={p.title} />
            ))}
          </div>
          <button className="deck-arrow" onClick={() => next('left')} aria-label="Next project">→</button>
        </div>
        <p className="deck-hint mono">Swipe or drag the card<span className="deck-keys"> · ← → keys</span></p>
      </div>

      {/* portal ke <body>: jendela detail menutupi seluruh layar, tidak ikut gaya section ini */}
      {open && createPortal(<ProjectModal project={open} onClose={() => setOpen(null)} fixed />, document.body)}
    </section>
  )
}
