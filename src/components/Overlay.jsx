import { useCallback, useEffect, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { profile } from '../data'
import { photoSrc, buildingSpots, touchMove } from '../world'

function Loader() {
  const { progress, active } = useProgress()
  const done = !active && progress >= 100
  const [gone, setGone] = useState(false)
  // hanya tampil saat pemuatan pertama
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 900)
    return () => clearTimeout(t)
  }, [done])
  if (gone) return null
  return (
    <div className={`loader ${done ? 'is-done' : ''}`}>
      <p className="eyebrow">Planting the garden</p>
      <div className="loader-bar"><span style={{ width: `${progress}%` }} /></div>
      <p className="loader-num">{Math.round(progress)}%</p>
    </div>
  )
}

// tutup dengan Esc tanpa ikut keluar dari mode jalan-jalan
function useEscape(onClose) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])
}

function Lightbox({ photo, onClose }) {
  useEscape(onClose)
  return (
    <div className="lightbox" onClick={onClose}>
      <figure onClick={(e) => e.stopPropagation()}>
        <img src={photoSrc(photo)} alt={photo.title} />
        <figcaption><b>{photo.year} · {photo.title}</b><br />{photo.text}</figcaption>
      </figure>
      <button className="btn ghost lightbox-close" onClick={onClose}>Close</button>
    </div>
  )
}

// galeri geser: swipe (layar sentuh), drag mouse, tombol panah, atau tombol ← → di keyboard.
// Klik gambar = buka layar penuh (onZoom), tetap di halaman ini.
function Gallery({ images, start = 0, big = false, onZoom, onIndex }) {
  const track = useRef()
  const drag = useRef(null)
  const [i, setI] = useState(start)
  const last = images.length - 1

  const go = useCallback((n) => {
    const el = track.current
    const k = Math.max(0, Math.min(last, n))
    el.scrollTo({ left: k * el.clientWidth, behavior: 'smooth' })
    setI(k)
  }, [last])

  useEffect(() => {
    const el = track.current
    el.scrollLeft = start * el.clientWidth
  }, [start])

  useEffect(() => { onIndex?.(i) }, [i, onIndex])

  // panah keyboard; capture + stopPropagation supaya karakter tidak ikut berjalan
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.stopPropagation()
      e.preventDefault()
      go(i + (e.key === 'ArrowRight' ? 1 : -1))
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [go, i])

  const onScroll = () => {
    if (drag.current) return
    const el = track.current
    setI(Math.round(el.scrollLeft / el.clientWidth))
  }

  // drag dengan mouse (sentuhan sudah ditangani browser lewat scroll-snap)
  const down = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    drag.current = { x: e.clientX, left: track.current.scrollLeft, moved: false }
    track.current.classList.add('dragging')
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 5) d.moved = true
    track.current.scrollLeft = d.left - dx
  }
  const up = (e) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    track.current.classList.remove('dragging')
    const dx = e.clientX - d.x
    if (!d.moved) { onZoom?.(i); return }
    go(Math.abs(dx) > track.current.clientWidth * 0.12 ? i - Math.sign(dx) : i)
  }

  return (
    <div className={`gal ${big ? 'gal-big' : ''}`}>
      <div className="gal-frame">
        <div className="gal-track" ref={track} onScroll={onScroll}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
          onClick={(e) => { if (e.pointerType !== 'mouse' && e.detail !== 0) onZoom?.(i) }}>
          {images.map((src, k) => (
            <div className="gal-slide" key={src}>
              <img src={src} alt="" draggable={false} loading={Math.abs(k - start) < 2 ? 'eager' : 'lazy'} />
            </div>
          ))}
        </div>
        {last > 0 && (
          <>
            <button className="gal-nav prev" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous image">‹</button>
            <button className="gal-nav next" onClick={() => go(i + 1)} disabled={i === last} aria-label="Next image">›</button>
          </>
        )}
        <span className="gal-count mono">{i + 1} / {images.length}</span>
      </div>
      {last > 0 && (
        <div className="gal-dots">
          {images.map((src, k) => <button key={src} className={k === i ? 'on' : ''} onClick={() => go(k)} aria-label={`Image ${k + 1}`} />)}
        </div>
      )}
    </div>
  )
}

export function ProjectModal({ project, onClose, fixed = false }) {
  const [zoom, setZoom] = useState(null) // index gambar yang dibuka layar penuh
  const [at, setAt] = useState(0)
  // Esc: tutup layar penuh dulu, baru jendela project
  useEscape(useCallback(() => (zoom !== null ? setZoom(null) : onClose()), [zoom, onClose]))
  const n = String(project.index + 1).padStart(2, '0')
  const images = project.images ?? []
  return (
    <div className={`lightbox ${fixed ? 'lightbox-page' : ''}`} onClick={onClose}>
      <article className="project-modal" onClick={(e) => e.stopPropagation()} style={{ '--accent': project.accent }}>
        <p className="mono pm-cat"><span>{n}</span> {project.category}</p>
        <h3 className="display">{project.title}</h3>
        <p className="pm-lead">{project.desc}</p>

        <div className="pm-row">
          <div>
            <p className="mono label">Tech stack</p>
            <ul className="chips pm-chips">{project.tech.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>

        {images.length > 0 && zoom === null && <Gallery images={images} start={at} onIndex={setAt} onZoom={setZoom} />}

        <p className="mono label">About the project</p>
        <p className="pm-desc">{project.details}</p>
        {project.features?.length > 0 && (
          <ul className="pm-features">{project.features.map((f) => <li key={f}>{f}</li>)}</ul>
        )}

        <div className="pm-actions">
          {project.link && <a className="btn red" href={project.link} target="_blank" rel="noreferrer">Open project ↗</a>}
          <button className="btn ghost" onClick={onClose}>Close <kbd>Esc</kbd></button>
        </div>
      </article>

      {zoom !== null && (
        <div className="viewer" onClick={(e) => { e.stopPropagation(); setZoom(null) }}>
          <div className="viewer-inner" onClick={(e) => e.stopPropagation()}>
            <Gallery images={images} start={zoom} big onIndex={setAt} />
          </div>
          <button className="btn ghost lightbox-close" onClick={(e) => { e.stopPropagation(); setZoom(null) }}>Close <kbd>Esc</kbd></button>
        </div>
      )}
    </div>
  )
}

function ContactRowHtml({ c }) {
  const [copied, setCopied] = useState(false)
  const live = c.href && c.href !== '#'
  const copy = () => {
    navigator.clipboard?.writeText(c.text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <li>
      <span className="mono">{c.label}</span>
      {live ? <a href={c.href} target="_blank" rel="noreferrer">{c.text} ↗</a> : <span>{c.text}</span>}
      <button className="btn ghost cm-copy" onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
    </li>
  )
}

function ContactModal({ onClose }) {
  useEscape(onClose)
  const email = profile.contacts.find((c) => c.label.toLowerCase() === 'email')
  return (
    <div className="lightbox" onClick={onClose}>
      <article className="project-modal contact-modal" onClick={(e) => e.stopPropagation()} style={{ '--accent': '#ff7eb6' }}>
        <p className="mono pm-cat"><span>✿</span> Get in touch · お問い合わせ</p>
        <h3 className="display">Contact me</h3>
        <p className="pm-desc">Open to opportunities, collaborations, or just a friendly chat. Pick whatever works best for you.</p>
        <ul className="cm-list">{profile.contacts.map((c) => <ContactRowHtml key={c.label} c={c} />)}</ul>
        <div className="pm-actions">
          {email && email.href !== '#' && <a className="btn red" href={email.href}>Send an email ↗</a>}
          <button className="btn ghost" onClick={onClose}>Close <kbd>Esc</kbd></button>
        </div>
      </article>
    </div>
  )
}

// teks di atas gerbang selama mode scroll (opacity diatur lewat CSS var --p)
export function ScrollIntro({ canEnter, onEnter }) {
  return (
    <>
      <div className="gate-intro">
        <p className="eyebrow"><span className="rule" /> 03 — Projects <span className="jp">· 庭園</span></p>
        <h2>Enter my garden.</h2>
        <p>Walk through my journey, step inside each building to explore a project, and say hi at the end of the path.</p>
        <div className="scroll-hint"><span />Scroll to open the gate</div>
      </div>
      <div className={`enter-cta ${canEnter ? 'show' : ''}`}>
        <button className="btn primary btn-lg" onClick={onEnter} tabIndex={canEnter ? 0 : -1}>
          Enter the Garden <span aria-hidden>→</span>
        </button>
        <p>or press <kbd>Enter</kbd> · you control the character</p>
      </div>
    </>
  )
}

// layar sentuh (HP/tablet): tidak ada keyboard, jadi tampilkan joystick
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

// joystick virtual untuk HP: geser bulatan untuk jalan, sampai pinggir = lari
function Joystick() {
  const base = useRef()
  const knob = useRef()
  const active = useRef(null)
  const R = 46 // jarak maksimal bulatan dari tengah (px)

  const set = (dx, dy) => {
    const d = Math.hypot(dx, dy)
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R }
    knob.current.style.transform = `translate(${dx}px, ${dy}px)`
    touchMove.x = dx / R
    touchMove.y = dy / R
    base.current.classList.toggle('run', Math.hypot(dx, dy) / R > 0.9)
  }
  const fromEvent = (e) => {
    const r = base.current.getBoundingClientRect()
    set(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2))
  }
  const down = (e) => {
    active.current = e.pointerId
    base.current.setPointerCapture(e.pointerId)
    fromEvent(e)
  }
  const move = (e) => { if (e.pointerId === active.current) fromEvent(e) }
  const up = (e) => {
    if (e.pointerId !== active.current) return
    active.current = null
    set(0, 0)
  }
  // lepas joystick saat keluar mode jalan-jalan
  useEffect(() => () => { touchMove.x = 0; touchMove.y = 0 }, [])

  return (
    <div className="joystick" ref={base} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <span className="joystick-knob" ref={knob} />
    </div>
  )
}

function FocusCard({ focus, onPhoto, onOpenProject, onOpenContact }) {
  if (!focus) return null
  const { type, data } = focus
  if (type === 'story') {
    return (
      <button className="photo-card glass" onClick={() => onPhoto(data)}>
        <img src={photoSrc(data)} alt="" />
        <span>
          <small className="mono">My journey · {data.year}</small>
          <b>{data.title}</b>
          <small>{isTouch ? 'Tap' : 'Click'} to view the photo</small>
        </span>
      </button>
    )
  }
  if (type === 'door') {
    return (
      <div className="toast glass toast-static" style={{ '--accent': data.accent }}>
        <span className="mono">{String(data.index + 1).padStart(2, '0')} · {data.category}</span>
        <b>{data.title}</b> — step into the glowing circle to go inside.
      </div>
    )
  }
  if (type === 'screen') {
    return (
      <button className="btn primary open-link" onClick={onOpenProject}>
        Open {data.title} {!isTouch && <kbd>E</kbd>}
      </button>
    )
  }
  if (type === 'contact') {
    return (
      <div className="contact-card glass">
        <p className="mono label">Contact me · お問い合わせ</p>
        <ul>
          {profile.contacts.map((c) => (
            <li key={c.label}>
              <span className="mono">{c.label}</span>
              {c.href && c.href !== '#'
                ? <a href={c.href} target="_blank" rel="noreferrer">{c.text} ↗</a>
                : <span>{c.text}</span>}
            </li>
          ))}
        </ul>
        <button className="btn red cc-open" onClick={onOpenContact}>Contact me →</button>
      </div>
    )
  }
  return null
}

export default function Overlay({ mode, world, focus, modal, fade, canEnter, onEnter, onExit, onOpenProject, onCloseModal, contactOpen, onOpenContact, onCloseContact }) {
  const [photo, setPhoto] = useState(null)
  const project = buildingSpots.find((b) => b.id === world)

  return (
    <div className="ui">
      <Loader />
      <div className={`fade ${fade ? 'on' : ''}`} />

      {mode === 'scroll' && <ScrollIntro canEnter={canEnter} onEnter={onEnter} />}

      {mode === 'explore' && (
        <>
          <div className="hud-brand glass">
            <strong>{profile.name}</strong>
            <span>{project ? `${project.category} · inside` : 'The Garden · 庭園'}</span>
          </div>

          <button className="btn ghost hud-exit glass" onClick={onExit}>{project ? 'Leave building' : 'Exit'} {!isTouch && <kbd>Esc</kbd>}</button>

          {isTouch ? (
            <>
              <Joystick />
              <div className="hud-keys hud-touch glass">
                <span><kbd>Joystick</kbd> walk · edge = run</span>
                <span><kbd>Swipe</kbd> look</span>
                <span><kbd>Pinch</kbd> zoom</span>
              </div>
            </>
          ) : (
            <div className="hud-keys glass">
              <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk</span>
              <span><kbd>Shift</kbd> run</span>
              <span><kbd>Drag</kbd> look around</span>
              <span><kbd>Scroll</kbd> zoom</span>
            </div>
          )}

          {!project && !focus && (
            <div className="toast glass">Follow the stone path: my journey comes first, then step into a building to explore a project. Say hi at the end!</div>
          )}
          {project && focus?.type === 'room' && (
            <div className="toast glass">Walk to the glowing screen and {isTouch ? 'tap' : 'click'} it to open the project. The frames show the tools I used.</div>
          )}

          <FocusCard focus={focus} onPhoto={setPhoto} onOpenProject={onOpenProject} onOpenContact={onOpenContact} />
        </>
      )}

      {photo && <Lightbox photo={photo} onClose={() => setPhoto(null)} />}
      {modal && project && <ProjectModal project={project} onClose={onCloseModal} />}
      {contactOpen && <ContactModal onClose={onCloseContact} />}
    </div>
  )
}
