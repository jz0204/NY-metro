import SkySelect from './SkySelect'
import CrowdSelect from './CrowdSelect'
import React, { useState, useRef, useEffect } from 'react'
import {
  ArrowLeft,
  Camera,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  UserRound,
  Footprints,
  Radio,
  Armchair,
  TrainFront,
  Eye,
  EyeOff,
  Hand,
  LogOut,
  SteeringWheel,
  DoorOpen,
  DoorClosed,
  Megaphone,
  CircleHelp,
  X,
  ShieldCheck,
  Check,
  LocateFixed,
  Mouse,
} from 'lucide-react'
import { Badge, IconButton } from './main'
import TripMap from './TripMap'
import Transfer from './Transfer'
import { trackReference } from './railway'
import { color, mph, title } from './network'
import { audio } from './sound'
import { islandBoarding } from './encounters.js'
import { switchHint, flipSwitch } from './cab.js'
import { Operation } from './operation'
import { View } from './scene/renderer'
import './ride.css'

const cameras = ['Cab', 'Passenger']
const keys = [
  ['W / ↑', 'Power up one notch'],
  ['S / ↓', 'Brake one notch'],
  ['Space', 'Full brake'],
  ['D', 'Open or close doors'],
  ['B', 'Sound the horn'],
  ['K / I', 'Headlights / cab light'],
  ['J', 'Windshield wiper'],
  ['C', 'Change camera'],
  ['P', 'Pause or resume'],
  ['F / X', 'Walk / train front'],
  ['M', 'Onboard map'],
  ['H', 'Show or hide HUD'],
  ['Drag', 'Look around'],
  ['L', 'Free look with mouse'],
  ['Double-click', 'Reset view'],
]

const walkKeys = [
  ['W A S D', 'Walk and strafe'],
  ['Shift', 'Run'],
  ['Drag / ← →', 'Look around'],
  ['L', 'Free look with mouse'],
  ['E', 'Board or step out'],
  ['V', 'Sit in the car or on a platform bench'],
  ['4 / 5', 'Sit facing a left or right window'],
  ['Z', 'Crouch or stand'],
  ['T', 'Transfers at this station'],
  ['R / G', 'Replay arrival / let train leave'],
  ['F / X', 'Walk / train front'],
  ['M', 'Onboard map'],
  ['H', 'Show or hide HUD'],
  ['C', 'Change camera'],
  ['P', 'Pause or resume'],
]
const moveCodes = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]
function Stick({ walker }) {
  const setPoint = (el, dx, dy) => {
    const k = Math.max(32, Math.hypot(dx, dy))
    walker.stick = [dx / k, dy / k]
    el.firstElementChild.style.transform = 'translate(' + (32 * dx) / k + 'px,' + (32 * dy) / k + 'px)'
  }
  const drag = (e) => {
    const el = e.currentTarget
    if (!el.hasPointerCapture(e.pointerId)) return
    const b = el.getBoundingClientRect()
    setPoint(el, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2)
  }
  useEffect(
    () => () => {
      walker.stick = [0, 0]
    },
    [],
  )
  return (
    <div
      className="walkStick"
      role="group"
      aria-label="Move character"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag(e)
      }}
      onPointerMove={drag}
      onLostPointerCapture={(e) => setPoint(e.currentTarget, 0, 0)}
    >
      <div />
    </div>
  )
}

function status(s) {
  if (s.finished) return 'End of the line'
  if (s.paused) return 'Simulation paused'
  if (s.alertTime > 0) return s.alert
  if (s.visit) {
    if (s.visit.kind === 'waiting') {
      const secs = Math.ceil(s.visit.wait + s.visit.duration)
      return 'Train due in ' + Math.floor(secs / 60) + '∶' + String(secs % 60).padStart(2, '0')
    }
    if (s.visit.kind === 'arriving') return s.open ? 'Doors opening' : 'Train arriving'
    if (s.visit.kind === 'empty') return 'On foot · Select a departure'
    return s.open ? 'Train about to leave' : s.door ? 'Doors closing' : 'Train leaving'
  }
  if (s.door < 1 && s.open) return 'Doors opening'
  if (s.door > 0 && !s.open) return 'Doors closing'
  if (s.open && (s.hold || s.walker.blocksDoors)) return 'Doors open · Waiting for you'
  if (s.open)
    return s.mode === 'ride' ? 'Doors open · ' + Math.ceil(s.dwell) + ' s' : 'Doors open · Close to depart'
  if (s.aligned) return 'Stopped · Open doors'
  if (s.applied < -0.01) return 'Braking'
  if (s.speed < 0.1) return 'Ready · Apply power'
  if (s.remaining < s.braking + 30 && !s.assist) return 'Brake for station'
  return s.applied > 0.05 ? 'Accelerating' : 'Coasting'
}

export default function Ride({
  data,
  session,
  leave,
  metric,
  volumeBtn,
  trafficState,
  time,
  enter,
  setSky,
  setCrowds,
}) {
  const [s] = useState(() => new Operation(session))
  const [, refresh] = useState(0)
  const [locked, setLocked] = useState(false)
  const [mapOpen, toggleMap] = useState(false)
  const [transfers, showTransfers] = useState(false)
  const [help, showHelp] = useState(false)
  const [camerasOpen, pickCamera] = useState(false)
  const [error, setError] = useState('')
  const [clean, setClean] = useState(false)
  useEffect(() => {
    s.updateTraffic(trafficState.trains, Date.now() / 1000)
  }, [trafficState.trains])
  const pointer = useRef(null)
  const canvas = useRef(),
    view = useRef()
  const canLock = typeof document.body.requestPointerLock === 'function'
  const unlock = () => {
    if (document.pointerLockElement === canvas.current) document.exitPointerLock()
  }
  const freeLook = () => {
    if (document.pointerLockElement === canvas.current) {
      unlock()
      return
    }
    if (s.paused || !canLock) return
    pickCamera(false)
    toggleMap(false)
    try {
      canvas.current.requestPointerLock()?.catch(() => s.message('Drag to look around in this browser'))
    } catch {
      s.message('Drag to look around in this browser')
    }
  }
  const driver = s.mode === 'drive'
  const walking = s.camera === 'Passenger'
  const walker = s.walker
  const locationName =
    walker.area === 'stairs'
      ? walker.localZ > walker.hall.end
        ? 'Mezzanine'
        : 'Stairs'
      : walker.outside
        ? 'Platform'
        : s.spec.gangway && Math.abs(walker.z - Math.round(walker.z / s.spec.length) * s.spec.length) < 0.52
          ? 'Gangway'
          : 'Car ' + (walker.car + 1) + ' of ' + s.spec.cars
  const repaint = () => refresh((x) => x + 1)
  const action = (fn) => () => {
    fn()
    repaint()
  }
  useEffect(() => {
    const change = () => {
      pointer.current = null
      setLocked(document.pointerLockElement === canvas.current)
    }
    const failure = () => s.message('Mouse look unavailable here · Drag to look')
    document.addEventListener('pointerlockchange', change)
    document.addEventListener('pointerlockerror', failure)
    return () => {
      unlock()
      document.removeEventListener('pointerlockchange', change)
      document.removeEventListener('pointerlockerror', failure)
    }
  }, [])
  useEffect(() => {
    if (s.paused || s.finished || mapOpen || help) unlock()
  }, [s.paused, s.finished, mapOpen, help])
  const changeCamera = (camera) => {
    if (camera === 'Cab' && walker.outside && !walker.board()) {
      s.message('Board after the train has stopped')
      pickCamera(false)
      return
    }
    walker.stop()
    s.camera = camera
    pickCamera(false)
    view.current?.center()
  }
  const platform = () => {
    pickCamera(false)
    if (walker.placeOutside(true)) changeCamera('Passenger')
    else s.message('Wait for the doors to open at a station')
    repaint()
  }
  const cycle = () => changeCamera(cameras[(cameras.indexOf(s.camera) + 1) % cameras.length])
  const takeControl = () => {
    if (!driver) s.switchMode()
    changeCamera('Cab')
  }
  const transfer = (open) => {
    if (!walker.outside) return
    s.paused = open
    walker.stop()
    toggleMap(false)
    pickCamera(false)
    showTransfers(open)
  }
  const watch = (coming) => {
    if (!walker.outside || s.visit) return
    if (coming) {
      if (!s.lookForTrain()) s.message('This train starts here')
    } else if (!s.letGo()) s.message('This train ends here')
    repaint()
  }
  const boardAcross = useRef()
  boardAcross.current = (passage) => {
    walker.stop()
    s.boarding = null
    enter('island', passage.station, passage.train, passage)
  }
  const cross = () => {
    if (walker.atExit) {
      leave(s.p.stops[s.stationIndex], walker.hall.exit)
      return
    }
    const passage = islandBoarding(s)
    if (passage) {
      boardAcross.current(passage)
      return
    }
    if (s.visit) {
      if (s.visit.kind === 'waiting') s.skipWait()
      else if (s.visit.kind === 'empty') transfer(true)
      return
    }
    if (walker.outside) walker.board()
    else if (walker.canCross) walker.placeOutside()
    else {
      s.hold = !s.hold
      s.message(s.hold ? 'Waiting at the next stop' : 'Automatic departure')
    }
    changeCamera('Passenger')
  }
  const stand = (target) => {
    if (walker.seat(target) === false && walker.area === 'platform')
      s.message('Walk closer to a wooden bench')
  }
  const windowSeat = (side, z) => {
    if (walker.outside) return
    changeCamera('Passenger')
    walker.windowSeat(side, z)
    repaint()
  }
  const restart = () => {
    const atStation = walker.outside
    s.reset(s.finished ? 0 : atStation ? s.stationIndex : s.aligned ? s.i : s.i - 1)
    if (atStation) walker.placeOutside(true)
    showHelp(false)
    repaint()
  }
  useEffect(() => {
    let raf,
      prev = performance.now(),
      last = 0
    try {
      view.current = new View(canvas.current, s, data, session.quality)
    } catch (e) {
      console.error(e)
      setError('The 3D view requires WebGL 2. Enable hardware acceleration in your browser and reload.')
      return () => audio.stop()
    }
    function tick(ms) {
      const dt = Math.max(0, Math.min(0.35, (ms - prev) / 1000))
      prev = ms
      s.advance(dt)
      if (s.boarding) {
        boardAcross.current(s.boarding)
        return
      }
      audio.update(s, view.current.headX)
      view.current.update(dt)
      if (ms - last > 80) {
        repaint()
        last = ms
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const hidden = () => {
      if (document.hidden) {
        s.paused = true
        s.walker.stop()
      }
    }
    const resetKeys = () => s.walker.stop()
    const release = (e) => s.walker.keys.delete(e.code)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', resetKeys)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      cancelAnimationFrame(raf)
      view.current?.dispose()
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', resetKeys)
    }
  }, [])
  useEffect(() => {
    const handle = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Escape') {
        if (locked) {
          unlock()
          return
        }
        if (transfers) transfer(false)
        else if (help) {
          showHelp(false)
          s.paused = false
        } else if (s.paused) s.paused = false
        else if (camerasOpen) pickCamera(false)
        else if (mapOpen) toggleMap(false)
        else leave()
        return
      }
      if (transfers) {
        if (e.code === 'KeyT' && !e.repeat) transfer(false)
        return
      }
      if (s.finished || error || help) return
      if (s.paused && e.code !== 'KeyP') return
      if (s.camera === 'Passenger' && moveCodes.includes(e.code)) {
        e.preventDefault()
        s.walker.keys.add(e.code)
        return
      }
      const commands = {
        KeyW: () => s.notch(s.power + 1),
        ArrowUp: () => s.notch(s.power + 1),
        KeyS: () => s.notch(s.power - 1),
        ArrowDown: () => s.notch(s.power - 1),
        Space: () => {
          if (!walking) s.notch(-5)
        },
        KeyD: () => s.doors(),
        KeyB: () => audio.horn(s),
        KeyK: () => flipSwitch(s, 'highBeam'),
        KeyI: () => flipSwitch(s, 'cabLight'),
        KeyJ: () => flipSwitch(s, 'wipers'),
        KeyP: () => {
          s.paused = !s.paused
          s.walker.stop()
        },
        KeyE: cross,
        KeyT: () => transfer(true),
        KeyR: () => watch(true),
        KeyG: () => watch(false),
        KeyX: platform,
        KeyV: () => {
          if (walking) stand()
        },
        KeyZ: () => {
          if (walking && !walker.sitting) walker.crouch = !walker.crouch
        },
        KeyF: () => changeCamera('Passenger'),
        KeyH: () => setClean(!clean),
        KeyL: freeLook,
        KeyM: () => {
          toggleMap(!mapOpen)
          setClean(false)
          pickCamera(false)
        },
        Digit1: () => changeCamera('Cab'),
        Digit2: () => changeCamera('Passenger'),
        Digit3: platform,
        Digit4: () => windowSeat(-1),
        Digit5: () => windowSeat(1),
        KeyC: cycle,
      }
      if (commands[e.code] && !help) {
        e.preventDefault()
        if (!e.repeat || ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(e.code)) commands[e.code]()
        repaint()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const section = s.section
  const reference = trackReference(s.p, s.d + s.spec.total * 0.5)
  const limit = section?.limit ?? null
  const limitHere = limit && Math.round(limit * (metric ? 1.609344 : 1))
  const unit = metric ? 'km/h' : 'mph'
  const speed = Math.round(s.speed * (metric ? 3.6 : mph))
  const m = Math.max(0, s.remaining)
  const distance = metric
    ? m > 1000
      ? (m / 1000).toFixed(2) + ' km'
      : Math.round(m) + ' m'
    : m > 402
      ? (m / 1609.34).toFixed(2) + ' mi'
      : Math.round(m * 3.28084) + ' ft'
  const station = s.p.stops[s.stationIndex]
  const passage = islandBoarding(s)
  const platformAction = passage
    ? 'Board ' + passage.train.p.line
    : s.visit
      ? { waiting: 'Skip wait', arriving: 'Arriving', departing: 'Leaving', empty: 'Next train' }[
          s.visit.kind
        ]
      : 'Board train'
  const platformStatus = !!s.visit && s.visit.kind !== 'arriving'
  const busy = !passage && s.visit && !s.away && !walker.atExit
  const pct = s.i ? (s.d - s.p.dist[s.i - 1]) / (s.p.dist[s.i] - s.p.dist[s.i - 1]) : 1
  const aim = () => {
    const box = canvas.current?.getBoundingClientRect()
    if (!box) return null
    return view.current?.hit(box.left + box.width * 0.5, box.top + box.height * 0.5)
  }
  const hover = locked && aim()
  const hint =
    {
      seat: walker.sitting ? 'Stand up' : 'Sit',
      left: 'Left window seat',
      right: 'Right window seat',
      cab: 'Take control',
      adjacent: passage ? 'Board ' + passage.train.p.line : '',
      door: walker.outside ? 'Board train' : 'Step out',
      open: driver ? (s.open ? 'Close doors' : 'Open doors') : '',
      horn: driver ? 'Sound horn' : '',
      lever: driver ? 'Drag lever' : '',
    }[hover] ||
    (driver && switchHint(s, hover))
  const modal = !!(s.paused || s.finished || help || error)
  return (
    <div
      className={'ride' + (walking ? ' walking' : '') + (clean && !modal ? ' clean' : '')}
      style={{ '--line': color(s.p.line) }}
    >
      <canvas
        ref={canvas}
        aria-label="3D train simulator"
        onPointerDown={(e) => {
          if (modal || pointer.current) return
          if (!locked) e.target.setPointerCapture(e.pointerId)
          pointer.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            travel: 0,
            offset: 0,
            partPower: s.power,
            part: locked ? aim() : view.current?.hit(e.clientX, e.clientY),
            seat: view.current?.seatTarget,
          }
          pickCamera(false)
        }}
        onPointerMove={(e) => {
          const state = pointer.current
          if (locked && !modal) {
            if (state?.part === 'lever' && driver) {
              state.offset -= e.movementY
              s.notch(state.partPower + Math.round(state.offset / 14))
            } else view.current?.look(e.movementX, e.movementY)
            if (state) state.travel += Math.hypot(e.movementX, e.movementY)
            return
          }
          if (!state || state.id !== e.pointerId) {
            if (!state && !modal) {
              const part = view.current?.hit(e.clientX, e.clientY)
              e.target.style.cursor = part ? 'pointer' : 'grab'
              e.target.title = switchHint(s, part) || ''
            }
            return
          }
          const dx = e.clientX - state.x,
            dy = e.clientY - state.y
          state.travel += Math.hypot(dx, dy)
          if (state.part === 'lever' && driver) {
            s.notch(Math.round(state.partPower ?? s.power) + Math.round((state.y - e.clientY) / 14))
          } else {
            view.current?.look(dx, dy)
            state.x = e.clientX
            state.y = e.clientY
          }
        }}
        onPointerUp={(e) => {
          const state = pointer.current
          if (!state || state.id !== e.pointerId) return
          if (state.travel < 7) {
            if (state.part === 'adjacent') {
              const passage = islandBoarding(s)
              if (passage) boardAcross.current(passage)
            }
            if (state.part === 'door') cross()
            if (state.part === 'seat') stand(state.seat)
            if (state.part === 'left' || state.part === 'right')
              windowSeat(state.part === 'left' ? -1 : 1, view.current.windowAt)
            if (state.part === 'cab') takeControl()
            if (state.part === 'open' && driver) s.doors()
            if (state.part === 'horn' && driver) audio.horn(s)
            if (state.part && driver && flipSwitch(s, state.part))
              e.target.title = switchHint(s, state.part) || ''
            if (state.part === 'lever' && driver) s.notch(0)
          }
          pointer.current = null
          repaint()
        }}
        onLostPointerCapture={(e) => {
          if (pointer.current?.id === e.pointerId) pointer.current = null
        }}
        onWheel={(e) => view.current?.zoom(e.deltaY)}
        onDoubleClick={() => view.current?.resetLook()}
      />
      {locked && !clean && !modal && (
        <div className={'reticle' + (hint ? ' actionable' : '')}>{hint && <span>{hint}</span>}</div>
      )}
      {clean && !modal && (
        <button className="showHud glass" aria-label="Show HUD" onClick={() => setClean(false)}>
          <Eye size={18} />
        </button>
      )}
      {walking && !modal && <Stick walker={walker} />}
      {!modal && !walking && section && (section.name || limitHere || section.track || reference) && (
        <div className="railGuide glass">
          {section.name && <span>{section.name}</span>}
          {reference ? (
            <span title="Matched MTA track">{reference}</span>
          ) : (
            section.track && <span>Track {section.track}</span>
          )}
          {!!limitHere && (
            <strong className={speed > limitHere ? 'fast' : ''} title="Mapped speed limit">
              {limitHere} <small>{unit}</small>
            </strong>
          )}
        </div>
      )}
      {mapOpen && !modal && !clean && (
        <TripMap {...{ data, s, trafficState, time, enter }} close={() => toggleMap(false)} />
      )}
      <div className="rideTop" inert={modal} aria-hidden={modal}>
        <div className="trip glass">
          <IconButton title="Back to map" onClick={leave}>
            <ArrowLeft />
          </IconButton>
          <Badge line={s.p.line} size={36} />
          <div>
            <strong>{s.p.dest}</strong>
            <small>
              {walking ? locationName : driver ? 'Driver' : 'Passenger'} · {s.spec.model} · Simulation
            </small>
          </div>
        </div>
        <div className="viewControls glass">
          <button
            onClick={() => {
              pickCamera(!camerasOpen)
              toggleMap(false)
            }}
          >
            <Camera size={18} />
            {walking && walker.outside ? 'On foot' : s.camera}
          </button>
          {!walking && (
            <button className="walkButton" onClick={action(() => changeCamera('Passenger'))} title="Walk (F)">
              <Footprints size={17} />
              Walk
            </button>
          )}
          <IconButton
            title="Onboard map"
            className={mapOpen ? 'yellow' : ''}
            aria-pressed={mapOpen}
            onClick={() => {
              toggleMap(!mapOpen)
              pickCamera(false)
            }}
          >
            <MapIcon />
          </IconButton>
          <IconButton title="Center camera" onClick={() => view.current?.resetLook()}>
            <LocateFixed />
          </IconButton>
          <button
            className="rate"
            title="Simulation speed"
            onClick={action(() => (s.rate = s.rate === 4 ? 1 : s.rate * 2))}
          >
            {s.rate}×
          </button>
          <IconButton title="Pause" onClick={action(() => (s.paused = !s.paused))}>
            {s.paused ? <Play /> : <Pause />}
          </IconButton>
          {volumeBtn}
          <IconButton title="Hide HUD" onClick={() => setClean(true)}>
            <EyeOff />
          </IconButton>
          <IconButton
            title="Controls and options"
            onClick={() => {
              showHelp(true)
              s.paused = true
            }}
          >
            <CircleHelp />
          </IconButton>
          {camerasOpen && (
            <div className="cameraMenu panel">
              {cameras
                .filter((c) => !s.visit || c !== 'Cab')
                .map((c) => (
                  <button key={c} onClick={() => changeCamera(c)}>
                    {c === 'Passenger' ? 'Passenger · Walk' : c}
                    {c === s.camera && <Check size={16} />}
                  </button>
                ))}
              {canLock && (
                <button className="freeLook" onClick={freeLook}>
                  <span>
                    <Mouse size={15} />
                    Mouse look
                  </span>
                  <kbd>L</kbd>
                </button>
              )}
              {!walker.outside && (
                <>
                  <button onClick={() => windowSeat(-1)}>
                    Left window seat<kbd>4</kbd>
                  </button>
                  <button onClick={() => windowSeat(1)}>
                    Right window seat<kbd>5</kbd>
                  </button>
                </>
              )}
              {walking && !walker.sitting && (
                <button
                  onClick={() => {
                    walker.crouch = !walker.crouch
                    pickCamera(false)
                  }}
                >
                  {walker.crouch ? 'Stand up' : 'Crouch'}
                  <kbd>Z</kbd>
                </button>
              )}
              <button onClick={platform} title="Walk to the front of a stopped train">
                Train front <kbd>X</kbd>
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="rideBottom" inert={modal} aria-hidden={modal}>
        <section className="hud glass">
          <div className="speed">
            <span>{speed}</span>
            {unit}
          </div>
          <div className="progress">
            <div>
              <small>{s.visit ? 'Platform' : s.aligned ? 'At station' : 'Next stop'}</small>
              <strong>{s.aligned || platformStatus ? '' : distance}</strong>
            </div>
            <strong>{title(data.stops[station][0])}</strong>
            <div className="segment">
              <span style={{ width: (platformStatus ? 100 : Math.max(0, Math.min(100, pct * 100))) + '%' }} />
            </div>
            <small className="readout">
              {passage ? passage.train.p.line + ' to ' + passage.train.p.dest : status(s)}
            </small>
          </div>
        </section>
        {walking ? (
          <section className="walkActions glass">
            <div className="walkHints">
              <span className="walkDesktop">
                <kbd>WASD</kbd> Move <kbd>Shift</kbd> Run
              </span>
              <span className="walkMobile">Joystick to move</span>
              <span>{locked ? 'L to release mouse' : 'Drag to look'}</span>
            </div>
            <div>
              {(!walker.outside || walker.besideBench) && (
                <button onClick={action(stand)} title="Sit or stand (V)">
                  {walker.sitting ? <Footprints /> : <Armchair />}
                  {walker.sitting ? 'Stand' : 'Sit'}
                </button>
              )}
              <button
                disabled={!!busy}
                className={walker.outside || s.hold ? 'illuminated' : ''}
                onClick={action(cross)}
              >
                {walker.atExit ? (
                  <LogOut />
                ) : walker.outside ? (
                  <TrainFront />
                ) : walker.canCross ? (
                  <DoorOpen />
                ) : (
                  <Hand />
                )}
                {walker.atExit
                  ? 'Exit station'
                  : walker.outside
                    ? platformAction
                    : walker.canCross
                      ? 'Step out'
                      : s.hold
                        ? 'Release hold'
                        : 'Hold next stop'}
                <kbd>E</kbd>
              </button>
              {walker.outside ? (
                <>
                  <button className="transferButton" title="Transfers (T)" onClick={() => transfer(true)}>
                    <Shuffle /> Transfer
                  </button>
                  {!walker.besideBench && (
                    <button className="frontButton" title="Train front (X)" onClick={platform}>
                      <Footprints />
                      Train front
                    </button>
                  )}
                </>
              ) : (
                <button className="illuminated" onClick={action(takeControl)}>
                  <SteeringWheel />
                  Drive
                </button>
              )}
            </div>
          </section>
        ) : driver ? (
          <section className="drive glass">
            <div className="notches">
              <div>
                <span>Brake</span>
                <strong>{s.power === 0 ? 'Coast' : (s.power < 0 ? 'B' : 'P') + Math.abs(s.power)}</strong>
                <span>Power</span>
              </div>
              <input
                title="Brake and power"
                aria-label="Brake and power"
                min="-5"
                max="5"
                type="range"
                value={s.power}
                onChange={(e) => {
                  s.notch(+e.target.value)
                  repaint()
                }}
              />
            </div>
            <div className="controls">
              <button onClick={action(() => s.notch(s.power - 1))}>
                Brake <kbd>S</kbd>
              </button>
              <button onClick={action(() => s.notch(s.power + 1))}>
                Power <kbd>W</kbd>
              </button>
              <button className={s.aligned ? 'illuminated' : ''} onClick={action(() => s.doors())}>
                {s.open ? <DoorClosed size={17} /> : <DoorOpen size={17} />}
                {s.open ? 'Close' : 'Open'} <kbd>D</kbd>
              </button>
              <button
                className="hornButton"
                aria-label="Sound horn"
                title="Sound horn (B)"
                onClick={() => audio.horn(s)}
              >
                <Megaphone size={16} />
              </button>
            </div>
          </section>
        ) : (
          <div className="rideActions glass">
            <button onClick={action(() => changeCamera('Passenger'))}>
              <Footprints size={19} /> Walk
            </button>
            <button onClick={action(takeControl)}>
              <SteeringWheel size={19} />
              Take control
            </button>
          </div>
        )}
      </div>
      {transfers && (
        <Transfer
          data={data}
          trains={trafficState.trains}
          time={time}
          s={s}
          enter={enter}
          close={() => transfer(false)}
          watch={watch}
        />
      )}
      {modal && !transfers && (
        <div className="modal">
          <section className="panel">
            <div className="paneltitle">
              {error
                ? 'Rendering unavailable'
                : s.finished
                  ? 'End of the line'
                  : help
                    ? 'Controls'
                    : 'Paused'}
              {!s.finished && !error && (
                <IconButton
                  title="Resume simulation"
                  onClick={() => {
                    s.paused = false
                    showHelp(false)
                  }}
                >
                  <X />
                </IconButton>
              )}
            </div>
            <div className="options">
              {error ? (
                <p>{error}</p>
              ) : s.finished ? (
                <>
                  <p>You've arrived at {s.p.dest}.</p>
                  <button className="row" onClick={restart}>
                    <RotateCcw size={18} />
                    Start route again
                  </button>
                </>
              ) : (
                <>
                  {help && (
                    <>
                      {(walking ? walkKeys : keys).map(([k, v]) => (
                        <div className="keyRow" key={k}>
                          {v}
                          <kbd>{k}</kbd>
                        </div>
                      ))}
                      <p>
                        {walking
                          ? 'Walk through open doors, explore the platform or climb the stairs to the fare gates. Open Transfers to watch a train arrive, let it leave or choose another service.'
                          : 'Use the lever in the cab or the power slider. Stop within 7 m of the marker and open the doors. Close them before applying power. The track readout shows mapped speed limits where available. Switch off brake assist to control the full approach.'}
                      </p>
                    </>
                  )}
                  <SkySelect
                    mode={s.sky}
                    setMode={(value) => {
                      setSky(value)
                      s.sky = value
                      if (view.current) view.current.dirty = true
                      repaint()
                    }}
                  />
                  <CrowdSelect
                    mode={s.crowds}
                    setMode={(value) => {
                      setCrowds(value)
                      s.crowds = value
                      if (view.current) view.current.dirty = true
                      repaint()
                    }}
                  />
                  <button className="row" onClick={action(() => (s.announcements = !s.announcements))}>
                    <Radio size={18} />
                    Announcements {s.announcements ? 'on' : 'off'}
                  </button>
                  <button className="row" onClick={action(() => (s.assist = !s.assist))}>
                    <ShieldCheck size={18} />
                    Brake assist {s.assist ? 'on' : 'off'}
                  </button>
                  <button
                    className="row"
                    disabled={!!s.visit}
                    onClick={action(() => {
                      s.switchMode()
                      s.paused = false
                      showHelp(false)
                    })}
                  >
                    {driver ? <UserRound size={18} /> : <SteeringWheel size={18} />}
                    {driver ? 'Ride as passenger' : 'Drive this train'}
                  </button>
                  <button className="row" onClick={restart}>
                    <RotateCcw size={18} />
                    Reset to station
                  </button>
                </>
              )}
              <button className="row" onClick={leave}>
                <ArrowLeft size={18} />
                Back to map
              </button>
              {!error && !s.finished && (
                <button
                  className="primary"
                  onClick={() => {
                    s.paused = false
                    showHelp(false)
                  }}
                >
                  <Play size={16} />
                  Resume
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
