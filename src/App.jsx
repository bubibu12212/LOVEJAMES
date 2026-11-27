import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { KeyboardControls, PerformanceMonitor } from '@react-three/drei'
import Overlay from './components/Overlay'
import { Nav, Hero, About, Contact } from './components/Sections'
import ProjectDeck from './components/ProjectDeck'

// taman 3D (kode + model pohon & karakter) baru diunduh saat pengunjung mendekati section Projects
const Scene = lazy(() => import('./components/Scene'))

const keyMap = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'back', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
]

export default function App() {
  const [mode, setMode] = useState('scroll') // scroll | explore
  const [world, setWorld] = useState('garden') // garden | id project
  const [focus, setFocus] = useState(null) // hal di dekat pemain
  const [modal, setModal] = useState(false) // jendela detail project
  const [contactOpen, setContactOpen] = useState(false) // jendela kontak
  const [fade, setFade] = useState(false)
  const [inView, setInView] = useState(false)
  const [near, setNear] = useState(false)
  const [dpr, setDpr] = useState(1)
  const [canEnter, setCanEnter] = useState(false)
  const section = useRef()
  const stage = useRef()
  const progress = useRef(0)

  const enter = useCallback(() => {
    setMode('explore')
    document.body.classList.add('locked')
  }, [])

  const exit = useCallback(() => {
    setMode('scroll')
    setFocus(null)
    setModal(false)
    setContactOpen(false)
    setWorld('garden')
    document.body.classList.remove('locked')
  }, [])

  const switchWorld = useCallback((target) => {
    setFade(true)
    setTimeout(() => {
      setFocus(null)
      setModal(false)
      document.body.style.cursor = ''
      setWorld(target)
      setTimeout(() => setFade(false), 150)
    }, 450)
  }, [])

  // di dalam gedung: Esc / tombol Exit = keluar gedung (kembali ke taman), bukan keluar dari mode jalan-jalan
  const leave = useCallback(() => {
    if (world !== 'garden') switchWorld('garden')
    else exit()
  }, [world, switchWorld, exit])

  // progres scroll di section Projects: 0 = gerbang tertutup, 1 = gerbang terbuka penuh
  useEffect(() => {
    const onScroll = () => {
      const el = section.current
      const range = el.offsetHeight - window.innerHeight
      const top = el.getBoundingClientRect().top + window.scrollY
      const p = Math.min(1, Math.max(0, (window.scrollY - top) / range))
      progress.current = p
      stage.current.style.setProperty('--p', p.toFixed(3))
      // tombol masuk muncul setelah gerbang terbuka; user sendiri yang memutuskan masuk
      setCanEnter(p > 0.55)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'scroll' || !canEnter) return
    const key = (e) => { if (e.key === 'Enter') enter() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [mode, canEnter, enter])

  // hanya render 3D saat section terlihat (hemat baterai)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(section.current)
    // taman disiapkan di belakang layar: saat pengunjung mendekati section Projects, atau saat browser
    // santai beberapa detik setelah halaman terbuka (tidak bentrok dengan animasi pembuka hero)
    const go = () => setNear(true)
    const pre = new IntersectionObserver(([e]) => { if (e.isIntersecting) go() }, { rootMargin: '400px 0px' })
    pre.observe(section.current)
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 1))
    const cancel = window.cancelIdleCallback ?? clearTimeout
    let id
    const wait = setTimeout(() => { id = idle(go, { timeout: 3000 }) }, 6000)
    return () => { io.disconnect(); pre.disconnect(); clearTimeout(wait); if (id) cancel(id) }
  }, [])

  useEffect(() => {
    if (mode !== 'explore') return
    const key = (e) => {
      if (e.key === 'Escape') leave()
      // E = buka project saat berdiri di depan layar
      if ((e.key === 'e' || e.key === 'E') && focus?.type === 'screen') setModal(true)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [mode, leave, focus])


  const openProject = useCallback(() => setModal(true), [])
  const openContact = useCallback(() => setContactOpen(true), [])

  return (
    <>
      <Nav />
      <Hero />
      <About />

      <section className="projects" id="projects">
        <div className="gate-section" ref={section}>
          <div className={`stage ${mode === 'explore' ? 'is-explore' : ''}`} ref={stage}>
            <KeyboardControls map={keyMap}>
              {near && <Canvas
                shadows="percentage"
                dpr={dpr}
                gl={{ powerPreference: 'high-performance' }}
                frameloop={inView || mode === 'explore' ? 'always' : 'never'}
                camera={{ position: [0, 2.6, 22], fov: 50, near: 0.1, far: 500 }}
              >
                {/* resolusi turun otomatis kalau FPS perangkat rendah */}
                <PerformanceMonitor onIncline={() => setDpr(1.5)} onDecline={() => setDpr(1)} flipflops={3} onFallback={() => setDpr(1)} />
                <Suspense fallback={null}>
                  <Scene
                    mode={mode}
                    world={world}
                    progressRef={progress}
                    onFocus={setFocus}
                    onWorldSwitch={switchWorld}
                    onOpenProject={openProject}
                    onOpenContact={openContact}
                  />
                </Suspense>
              </Canvas>}
            </KeyboardControls>
            <Overlay
              mode={mode}
              world={world}
              focus={focus}
              modal={modal}
              fade={fade}
              canEnter={canEnter}
              onEnter={enter}
              onExit={leave}
              onOpenProject={openProject}
              onCloseModal={() => setModal(false)}
              contactOpen={contactOpen}
              onOpenContact={openContact}
              onCloseContact={() => setContactOpen(false)}
            />
          </div>
        </div>
      </section>

      <ProjectDeck />

      <Contact />
    </>
  )
}
