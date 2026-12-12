import SkySelect from './SkySelect'
import CrowdSelect from './CrowdSelect'
import { journeys, startJourney } from './journeys'
import { skies } from './sky'
import { connectInfrastructure } from './infrastructure'
import { adjacentTrains, arrivalsAt } from './tracking'
import { asset } from './assets'
import React, { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Map as MapIcon,
  TrainFront,
  Route,
  Search,
  Volume2,
  VolumeX,
  Settings,
  X,
  Plus,
  Minus,
  Layers,
  Maximize,
  Minimize,
  LocateFixed,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Gauge,
  UserRound,
  Footprints,
  SteeringWheel,
  TrainTrack,
  MapPin,
  Radio,
  Info,
} from 'lucide-react'
import {
  prepare,
  unzip,
  color,
  ink,
  order,
  family,
  filters,
  bullet,
  title,
  stock,
  vintage,
  now,
  stateAt,
  point,
  nearest,
  traffic,
  demoTrain,
  mph,
} from './network'
import { feeds, readFeed } from './feeds'
import { MetroMap, project, loadCity } from './map'
import { audio } from './sound'
import './style.css'

const Ride = lazy(() => import('./Ride'))
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
})
const groups = ['1 2 3', '4 5 6', '7', 'A C E', 'B D F M', 'G', 'J Z', 'L', 'N Q R W', 'GS SI']
const root = createRoot(document.getElementById('root'))
const eta = (s) => (s <= 10 ? 'Now' : s < 60 ? '< 1 min' : Math.ceil(s / 60) + ' min')
export const number = (t) => (t.demo ? 'SIM' : t.id.split('_')[0])
export function Badge({ line, size = 26 }) {
  return (
    <span
      className={'badge' + (line.endsWith('X') ? ' express' : '')}
      style={{
        background: color(line),
        color: ink(line),
        width: size,
        height: size,
        fontSize: size * (line === 'SI' ? 0.46 : 0.615),
      }}
    >
      <span>{bullet(line)}</span>
    </span>
  )
}
export function IconButton({ title, children, className = '', ...rest }) {
  return (
    <button className={'icon ' + className} title={title} aria-label={title} {...rest}>
      {children}
    </button>
  )
}
function Close({ onClick }) {
  return (
    <IconButton title="Close" className="close" onClick={onClick}>
      <X size={18} />
    </IconButton>
  )
}

function TrainPhoto({ train, close }) {
  const l = train.p.line
  const image =
    family(l) === '7' ? '7' : vintage(l) ? 'train1' : stock(l)[0].startsWith('R211') ? 'train2' : 'train0'
  return (
    <div className="photo">
      <div className={'photobox ' + image}>
        <img alt={stock(l)[0] + ' train illustration'} src={asset('/img/' + image + '.webp')} />
        {image !== '7' && (
          <div className="sign">
            <Badge line={l} size={21} />
          </div>
        )}
      </div>
      <span className="tag">
        <TrainFront size={14} />
        {train.demo ? 'Practice run' : (train.live ? 'Train ' : 'Scheduled ') + number(train)}
      </span>
      <Close onClick={close} />
    </div>
  )
}
function TrainHeading({ train, data }) {
  return (
    <div className="heading">
      <Badge line={train.p.line} size={46} />
      <div>
        <h2>{data.routes[train.p.line]}</h2>
        <div className="destination">
          <ArrowRight size={15} strokeWidth={2.25} />
          {train.p.dest}
        </div>
      </div>
    </div>
  )
}
function Stops({ train, data, time, expanded, onStop }) {
  const { i, stopped } = stateAt(train, time),
    ref = useRef(null)
  useEffect(() => {
    if (expanded) ref.current.scrollTop = Math.max(0, (i - 2) * ref.current.firstChild.offsetHeight)
  }, [expanded])
  const start = expanded ? 0 : i
  return (
    <div
      ref={ref}
      className={'stops' + (expanded ? ' expanded' : '')}
      style={{ '--line': color(train.p.line) }}
    >
      {train.p.stops.slice(start, expanded ? undefined : start + 3).map((id, j) => {
        const idx = start + j
        return (
          <button
            key={idx}
            onClick={() => onStop(id)}
            className={idx < i ? 'past' : idx === i ? 'first' : ''}
          >
            <i />
            <span>{title(data.stops[id][0])}</span>
            <small>
              {idx < i ? 'Passed' : idx === i && stopped ? 'At stop' : eta(train.times[idx * 2] - time)}
            </small>
          </button>
        )
      })}
    </div>
  )
}
function Card({ data, train, time, close, onStop, enter, metric }) {
  const [expanded, expand] = useState(false)
  const [mobile, show] = useState(false)
  const l = train.p.line
  const [model, cars] = stock(l)
  const s = stateAt(train, time)
  return (
    <section className={'panel card' + (mobile ? ' opened' : '')}>
      {!expanded && <TrainPhoto train={train} close={close} />}
      {expanded && (
        <div className="paneltitle">
          <IconButton title="Back to train" onClick={() => expand(false)}>
            <ChevronLeft />
          </IconButton>
          Full route
          <Close onClick={close} />
        </div>
      )}
      <div className="content">
        <div className="mobileButtons">
          <IconButton title="Train details" onClick={() => show(!mobile)}>
            {mobile ? <ChevronDown /> : <ChevronUp />}
          </IconButton>
          <Close onClick={close} />
        </div>
        <TrainHeading train={train} data={data} />
        {!expanded && (
          <div className="stats">
            <span title="Representative equipment">
              <TrainFront size={17} />
              {model}
            </span>
            <i />
            <span>
              <TrainTrack size={17} />
              {cars} cars
            </span>
            <i />
            <span title="Estimated speed">
              <Gauge size={18} />
              {Math.round(s.speed * (metric ? 3.6 : mph))} {metric ? 'km/h' : 'mph'}
            </span>
          </div>
        )}
        <div className="cardStops">
          {!expanded && (
            <div className="subhead">
              <span>{s.stopped ? 'At station' : 'Next stops'}</span>
              <button onClick={() => expand(true)}>
                Full route <ChevronRight size={15} />
              </button>
            </div>
          )}
          <Stops {...{ train, data, time, expanded, onStop }} />
        </div>
        <div className="actions">
          <button onClick={() => enter('ride')}>
            <UserRound />
            Ride
          </button>
          <button
            onClick={() => enter('walk', train.p.stops[s.i])}
            title={'Walk the platform at ' + title(data.stops[train.p.stops[s.i]][0])}
          >
            <Footprints />
            Walk
          </button>
          <button className="primary" onClick={() => enter('drive')}>
            <SteeringWheel />
            Drive
          </button>
        </div>
      </div>
    </section>
  )
}
function TrafficRow({ train, time, onClick, when }) {
  return (
    <button className="row" onClick={onClick}>
      <Badge line={train.p.line} size={30} />
      <div>
        <strong>{train.p.dest}</strong>
        <small>
          Train {number(train)} · {train.live ? 'Live' : 'Schedule'}
        </small>
      </div>
      {when != null && <small>{eta(when - time)}</small>}
      <ChevronRight size={16} />
    </button>
  )
}

function Access({ data, id, selected, station }) {
  const [expanded, expand] = useState(!!selected)
  const chosen = useRef(null)
  useEffect(() => {
    if (selected) expand(true)
  }, [selected])
  useEffect(() => {
    if (!expanded || !selected || !chosen.current) return
    const row = chosen.current,
      list = row.parentElement
    list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - (list.clientHeight - row.clientHeight) / 2)
  }, [selected, expanded])
  const exits = data.survey?.byStation?.[id] ?? []
  const [year] = data.survey?.stations?.[id] ?? []
  const info = data.stationInfo?.[id]
  const subtitle = [info?.[0], data.stops[id][3], year && 'Opened ' + year].filter(Boolean)
  return (
    <>
      <div className="stationInfo">{subtitle.join(' · ')}</div>
      {exits.length > 0 && (
        <div className="access">
          <button className="accessTitle" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <MapPin size={16} /> Entrances & exits <span>{exits.length}</span>
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {expanded && (
            <div className="accessList">
              <div className="nearestRoad">Nearby streets · select to locate on map</div>
              {exits.map((exit, i) => (
                <button
                  className="row"
                  ref={exit === selected ? chosen : null}
                  aria-pressed={exit === selected}
                  key={i}
                  onClick={() => station(id, exit)}
                >
                  <span className="exitIndex">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{exit[5] || title(data.stops[id][0])}</strong>
                    <small>
                      {exit[2].replace(' - ', ' · ')}
                      {exit[4] === 1 ? ' · Entry only' : exit[4] === 2 ? ' · Exit only' : ''}
                    </small>
                  </div>
                  <LocateFixed size={16} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}

function Browse({
  data,
  page,
  time,
  q,
  trainList,
  filter,
  select,
  station,
  focusLine,
  enter,
  close,
  switchPage,
}) {
  const { type, id } = page
  const normalize = (s) => s.toLowerCase().replace(/[-– ]+/g, ' ')
  const term = normalize(q.trim())
  const lines = order.filter(
    (l) =>
      !term ||
      l.toLowerCase().startsWith(term) ||
      bullet(l).toLowerCase() === term ||
      data.routes[l].toLowerCase().includes(term),
  )
  const trains = trainList.filter(
    (t) =>
      (!filter || type === 'search' || (filter.exact ? t.p.line : family(t.p.line)) === filter.line) &&
      (!term || t.id.toLowerCase().includes(term) || normalize(t.p.dest).includes(term)),
  )
  const stations = Object.keys(data.stops)
    .filter((s) => normalize(data.stops[s][0]).includes(term))
    .sort((a, b) => data.stops[a][0].localeCompare(data.stops[b][0]))
  const arrivals = type === 'station' ? arrivalsAt(trainList, id, time) : []
  const lineBtns = (items) =>
    items.map((l) => (
      <button key={l} className="row" onClick={() => focusLine(l)}>
        <Badge line={l} size={30} />
        <div>
          <strong>{data.routes[l]}</strong>
          <small>{trainList.filter((t) => t.p.line === l).length} active trains</small>
        </div>
        <ChevronRight size={16} />
      </button>
    ))
  const trainBtns = (items) =>
    items.map((t) => <TrafficRow key={t.id} train={t} time={time} onClick={() => select(t)} />)
  const scenic = data.corridors?.towers && (
    <button
      className="scenic"
      onClick={() => switchPage('rides')}
      style={{ '--shot': 'url(' + asset('/img/scene-east.webp') + ')' }}
    >
      <span>
        <strong>Scenic rides</strong>
        <small>{journeys.length} places to start</small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
  return (
    <section className={'panel browse' + (type === 'station' ? ' stationBrowse' : '')}>
      <div className="paneltitle">
        {type === 'station' ? (
          <>
            <MapPin size={20} />
            {title(data.stops[id][0])}
          </>
        ) : type === 'lines' ? (
          'Subway lines'
        ) : type === 'rides' ? (
          <>
            <button title="Back to lines" onClick={() => switchPage('lines')}>
              <ChevronLeft size={20} />
            </button>
            Scenic rides
          </>
        ) : type === 'trains' ? (
          <>
            Trains <span className="count">{trains.length}</span>
          </>
        ) : term ? (
          'Search results'
        ) : (
          'Find a station or train'
        )}
        <Close onClick={close} />
      </div>
      <div className="results">
        {type === 'station' && (
          <>
            <div className="pills">
              {order
                .filter((l) => data.serves[id].has(l))
                .map((l) => (
                  <button key={l} title={data.routes[l]} onClick={() => focusLine(l, id)}>
                    <Badge line={l} size={30} />
                  </button>
                ))}
            </div>
            <Access key={id} data={data} id={id} selected={page.exit} station={station} />
            <button className="walkStation" onClick={() => enter('walk', id, arrivals[0]?.[0])}>
              <Footprints size={18} /> Walk the platform <ChevronRight size={16} />
            </button>
            <h4>Upcoming arrivals</h4>
            {arrivals.slice(0, 30).map(([t, when]) => (
              <TrafficRow key={t.id} train={t} time={time} when={when} onClick={() => select(t)} />
            ))}
            {!arrivals.length && <p>No arrivals in current traffic. Select a line above to explore it.</p>}
          </>
        )}
        {type === 'lines' && (
          <>
            {scenic}
            {lineBtns(order)}
          </>
        )}
        {type === 'rides' && (
          <>
            <p className="chooseRide">
              Choose a starting point for a practice run. Switch between walking, riding and driving on the
              way.
            </p>
            <div className="excursions">
              {journeys.map((item) => (
                <button
                  key={item.id}
                  style={{ '--shot': 'url(' + asset('/img/scene-' + item.id + '.webp') + ')' }}
                  onClick={() => {
                    const train = startJourney(data, item, now())
                    if (train) enter(item.mode, item.stop, train, null, item)
                    else focusLine(item.line)
                  }}
                >
                  <Badge line={item.line} size={24} />
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {{ walk: 'Walk', ride: 'Ride', drive: 'Drive' }[item.mode]} ·{' '}
                      {item.sky === 'local' ? 'Underground' : skies[item.sky]}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {type === 'trains' && (
          <>
            {filter && (
              <button className="row" onClick={() => focusLine(filter.line)}>
                <Badge line={filter.line} />
                View line <ChevronRight size={16} />
              </button>
            )}
            {trains.length ? trainBtns(trains) : <p>No trains running on this line.</p>}
          </>
        )}
        {type === 'search' && (
          <>
            {!term && (
              <>
                {scenic}
                <h4>Explore lines</h4>
                <div className="pills">
                  {filters.map((l) => (
                    <button key={l} title={data.routes[l]} onClick={() => focusLine(l)}>
                      <Badge line={l} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {!!(term && lines.length) && (
              <>
                <h4>Lines</h4>
                {lineBtns(lines)}
              </>
            )}
            {!!stations.length && (
              <>
                <h4>Stations</h4>
                {stations.map((s) => (
                  <button key={s} className="row" onClick={() => station(s)}>
                    <MapPin size={18} />
                    <div>
                      <strong>{title(data.stops[s][0])}</strong>
                    </div>
                    <span className="mini">
                      {[...data.serves[s]].slice(0, 4).map((l) => (
                        <Badge key={l} line={l} size={18} />
                      ))}
                    </span>
                  </button>
                ))}
              </>
            )}
            {!!(term && trains.length) && (
              <>
                <h4>Trains</h4>
                {trainBtns(trains)}
              </>
            )}
            {!lines.length && !stations.length && !trains.length && (
              <p>No match. Try a station name, line or train number.</p>
            )}
          </>
        )}
      </div>
    </section>
  )
}
function Toggle({ checked, onClick, children }) {
  return (
    <button className="toggle" role="switch" aria-checked={checked} onClick={onClick}>
      {children}
      <i />
    </button>
  )
}
function App({ data }) {
  const [time, setTime] = useState(now)
  const [reports, setReports] = useState({})
  const [online, setOnline] = useState(true)
  const [trafficState, setTraffic] = useState(() => traffic(data, {}, now()))
  const { trains, fresh } = trafficState
  const [selection, setSelection] = useState(null)
  const touched = useRef(false)
  const [page, setPage] = useState({ type: 'map' })
  const [q, query] = useState('')
  const [filter, setFilter] = useState(null)
  const [popup, pop] = useState('')
  const [session, setSession] = useState(null)
  const [metric, setMetric] = useState(false)
  const [quality, setQuality] = useState('auto')
  const [sky, setSky] = useState('local')
  const [crowds, setCrowds] = useState('auto')
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(0.6)
  const [fullscreen, full] = useState(false)
  const [layers, setLayers] = useState({
    trains: true,
    stations: true,
    labels: true,
    streets: true,
    tracks: true,
  })
  const [scale, setScale] = useState([500, 56])
  const [following, follow] = useState(false)
  const search = useRef(),
    canvas = useRef(),
    map = useRef(),
    viewport = useRef({})
  const tab = page.type
  const selected = selection && (trains.find((t) => t.id === selection.id) ?? selection)
  function initial(list) {
    const n = list.filter((t) => t.p.direction === 'N')
    const [x, y] = project(-73.965, 40.747)
    return nearest(n, '7', x, y) ?? nearest(list, '7', x, y) ?? demoTrain(data.byLine[7][0], 1)
  }
  const train = tab === 'map' || tab === 'search' ? selected || initial(trains) : null
  const events = useRef({})
  events.current = {
    pick: (item, exit) => (typeof item === 'string' ? station(item, exit) : select(item, false)),
    dismiss: () => {
      pop('')
      if (tab === 'search') close()
    },
  }
  useEffect(() => {
    const interval = setInterval(() => {
      setTime(now())
      follow(!!map.current?.follow)
    }, 1000)
    const changed = () => full(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => {
      clearInterval(interval)
      document.removeEventListener('fullscreenchange', changed)
    }
  }, [])
  useEffect(() => {
    let active = true
    if (!online) {
      setReports({})
      return
    }
    async function refresh() {
      const fresh = {}
      await Promise.all(
        Object.keys(feeds).map(async (name) => {
          try {
            fresh[name] = await readFeed(name)
          } catch {
            /* age out the last good report */
          }
        }),
      )
      if (active) setReports((prev) => ({ ...prev, ...fresh }))
    }
    refresh()
    const id = setInterval(refresh, 20000)
    return () => {
      clearInterval(id)
      active = false
    }
  }, [online])
  useEffect(() => {
    const result = traffic(data, reports, now())
    setTraffic(result)
    setSelection((prev) => {
      if (!prev || (!touched.current && prev.live !== result.fresh.includes('irt')))
        return initial(result.trains)
      if (prev.demo) return prev
      const updated = result.trains.find((t) => t.id === prev.id)
      if (updated) return updated
      const [x, y] = point(prev.p, stateAt(prev, now()).d)
      const candidate = nearest(result.trains, prev.p.line, x, y)
      return candidate ?? demoTrain(prev.p)
    })
  }, [reports, Math.floor(time / 30)])
  useEffect(() => {
    if (session) return
    const instance = (map.current = new MetroMap(
      canvas.current,
      data,
      {
        pick: (item, exit) => events.current.pick(item, exit),
        dismiss: () => events.current.dismiss(),
        scale: (m, w) => setScale([m, w]),
      },
      viewport.current,
    ))
    return () => {
      instance.destroy()
      map.current = null
    }
  }, [!!session])
  useEffect(() => {
    map.current?.update({ train, trains, layers, filter, exit: page.exit })
  })
  useEffect(() => {
    const key = (e) => {
      if (session) return
      if (e.key === 'Escape') {
        if (popup) pop('')
        else close()
      }
      if (e.key === '/' && e.target !== search.current) {
        e.preventDefault()
        search.current.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function switchPage(type, id, exit) {
    touched.current = true
    pop('')
    setPage({ type, id, exit })
    if (type !== 'search') {
      query('')
      search.current?.blur()
    }
    if (type !== 'map' && map.current) map.current.follow = false
  }
  function close() {
    switchPage('none')
  }
  function select(t, center = true) {
    setSelection(t)
    switchPage('map')
    if (filter && (filter.exact ? t.p.line : family(t.p.line)) !== filter.line) setFilter(null)
    if (center) map.current.focus(...point(t.p, stateAt(t, now()).d).slice(0, 2))
  }
  function station(id, exit) {
    switchPage('station', id, exit)
    if (exit) {
      setLayers((l) => ({ ...l, tracks: true, stations: true }))
      return
    }
    map.current.focus(...data.stops[id].slice(1, 3), Math.max(0.29, map.current.view.k))
  }
  function focusLine(line, id, exact = true) {
    const m = map.current
    if (!line) {
      setFilter(null)
      m.home()
      setSelection(initial(trains))
      switchPage('map')
      return
    }
    const patterns = data.byLine[line].filter((p) => !id || p.stops.includes(id))
    const p = patterns[0]
    const pos = id ? data.stops[id].slice(1, 3) : [m.view.x + (m.space * 0.46) / m.view.k, m.view.y]
    const available = id ? trains.filter((t) => t.p.stops.indexOf(id) >= stateAt(t, time).i) : trains
    const t = nearest(available, line, ...pos) ?? demoTrain(p, Math.max(0, p.stops.indexOf(id)))
    select(t, false)
    setFilter({ line, exact })
    m.follow = false
    if (!id) m.fit(t.p)
  }
  function enter(mode, stationId, fromStation, position, journey) {
    const at = now()
    let chosen = fromStation ?? train
    if (!chosen) {
      const route =
        data.patterns
          .filter((p) => p.stops.includes(stationId) && p.stops.at(-1) !== stationId)
          .sort((a, b) => b.count - a.count)[0] ?? data.patterns.find((p) => p.stops.includes(stationId))
      if (!route) return
      chosen = demoTrain(route, route.stops.indexOf(stationId), at)
    }
    if (session) audio.stop()
    touched.current = true
    if (!muted) audio.start(volume)
    const traffic = adjacentTrains(trains, chosen.p)
    pop('')
    setSelection(chosen)
    setSession({
      train: chosen,
      quality,
      crowds,
      sky: journey?.sky ?? sky,
      windowSeat: journey?.side,
      mode: mode === 'drive' ? 'drive' : 'ride',
      traffic,
      at,
      explore: mode === 'walk' || mode === 'arrival' ? chosen.p.stops.indexOf(stationId) : null,
      waitForTrain: mode === 'arrival',
      boarding: mode === 'island' ? position : null,
      position,
    })
  }
  function sound() {
    if (muted && session) audio.start(volume)
    audio.setVolume(muted ? volume : 0)
    setMuted(!muted)
  }
  const volumeBtn = (
    <IconButton title={muted ? 'Turn sound on' : 'Mute sound'} onClick={sound}>
      {muted ? <VolumeX /> : <Volume2 />}
    </IconButton>
  )
  if (session)
    return (
      <Suspense fallback={<div className="loading">Boarding train…</div>}>
        <Ride
          key={session.at}
          {...{ data, session, metric, volumeBtn, trafficState, time, enter, setSky, setCrowds }}
          leave={(stationId, exit) => {
            if (typeof stationId === 'string' && data.stops[stationId]) {
              setFilter(null)
              switchPage('station', stationId, exit)
              if (exit) setLayers((l) => ({ ...l, tracks: true, stations: true }))
              viewport.current.k = Math.max(1.6, viewport.current.k || 0)
              const [_, x, y] = data.stops[stationId]
              Object.assign(viewport.current, { x, y })
            }
            audio.stop()
            setSession(null)
          }}
        />
      </Suspense>
    )
  const status = fresh.length === 8 ? 'Live' : fresh.length ? 'Mixed' : 'Schedule'
  const togglePopup = (name) => pop(popup === name ? '' : name)
  return (
    <>
      <header>
        <button className="brand" title="Reset map" onClick={() => focusLine(null)}>
          <img src={asset('/mark.svg')} alt="" />
          <span>
            NYC Subway <small>Simulator</small>
          </span>
        </button>
        <nav>
          {[
            ['map', MapIcon, 'Map'],
            ['trains', TrainFront, 'Trains'],
            ['lines', Route, 'Lines'],
          ].map(([name, Icon, label]) => (
            <button
              key={name}
              className={
                (
                  name === 'map'
                    ? !['lines', 'rides', 'trains'].includes(tab)
                    : name === (tab === 'rides' ? 'lines' : tab)
                )
                  ? 'active'
                  : ''
              }
              onClick={() => switchPage(name)}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <div className="right">
          <button className={'status ' + status} onClick={() => togglePopup('feeds')}>
            <i />
            {status}
            <ChevronDown size={14} />
          </button>
          <time>
            {clock
              .format(time * 1000)
              .split(' ')
              .slice(0, -1)
              .join(' ')}{' '}
            <span>
              {clock
                .format(time * 1000)
                .split(' ')
                .at(-1)}
            </span>
          </time>
          <b />
          {volumeBtn}
          <IconButton title="Settings" onClick={() => togglePopup('settings')}>
            <Settings />
          </IconButton>
        </div>
      </header>
      <main>
        <canvas ref={canvas} className="map" aria-label="Interactive New York City subway map" />
        <div className="left">
          <div className="search panel">
            <Search size={20} />
            <input
              aria-label="Search"
              placeholder="Search stations, lines, trains…"
              ref={search}
              value={q}
              onFocus={() => switchPage('search')}
              onChange={(e) => query(e.target.value)}
            />
            {tab === 'search' ? <Close onClick={close} /> : <kbd>/</kbd>}
          </div>
          {train && tab === 'map' ? (
            <Card key={train.id} {...{ data, train, time, close, onStop: station, enter, metric }} />
          ) : (
            tab !== 'none' && (
              <Browse
                {...{
                  data,
                  page,
                  time,
                  q,
                  trainList: trains,
                  filter,
                  select,
                  station,
                  focusLine,
                  enter,
                  close,
                  switchPage,
                }}
              />
            )
          )}
        </div>
        <div className="tools">
          <div className="panel">
            <IconButton
              title="Map layers"
              className={popup === 'layers' ? 'yellow' : ''}
              onClick={() => togglePopup('layers')}
            >
              <Layers />
            </IconButton>
          </div>
          <div className="panel">
            <IconButton title="Zoom in" onClick={() => map.current.zoom(1.42)}>
              <Plus />
            </IconButton>
            <IconButton title="Zoom out" onClick={() => map.current.zoom(1 / 1.42)}>
              <Minus />
            </IconButton>
          </div>
          <div className="panel">
            <IconButton
              title={following ? 'Stop following' : 'Follow train'}
              className={following ? 'yellow' : ''}
              onClick={() => {
                if (following) {
                  map.current.follow = false
                  follow(false)
                  return
                }
                if (!train) switchPage('map')
                map.current.follow = true
                follow(true)
                map.current.lastFollow = 0
              }}
            >
              <LocateFixed />
            </IconButton>
          </div>
          {data.survey && train && (
            <div className="panel">
              <IconButton
                title="Track detail"
                onClick={() => {
                  const m = map.current
                  const [x, y] = point(train.p, stateAt(train, now()).d)
                  const close = m.view.k > 1
                  setLayers((l) => ({ ...l, tracks: true }))
                  m.focus(x, y, close ? 0.223 : 4.16)
                  m.follow = true
                  follow(true)
                }}
              >
                <TrainTrack />
              </IconButton>
            </div>
          )}
          <div className="panel wide">
            <IconButton
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              onClick={() =>
                fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()
              }
            >
              {fullscreen ? <Minimize /> : <Maximize />}
            </IconButton>
          </div>
        </div>
        <div className="filterScroll">
          <div className="bar panel">
            <button className={!filter ? 'all chosen' : 'all'} onClick={() => focusLine(null)}>
              All
            </button>
            <i />
            {groups.map((g) => (
              <div key={g}>
                {g.split(' ').map((l) => (
                  <button
                    key={l}
                    className={filter && family(filter.line) === l ? 'chosen' : ''}
                    title={l === 'GS' ? 'Shuttles' : data.routes[l]}
                    aria-label={'Line ' + bullet(l)}
                    onClick={() => focusLine(filter?.line === l ? null : l, null, false)}
                  >
                    <Badge line={l} size={26} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="scale">
          <span style={{ width: scale[1] }} />
          {scale[0] >= 1000 ? scale[0] / 1000 + ' km' : scale[0] + ' m'}
        </div>
        <button className="credits" onClick={() => togglePopup('about')}>
          MTA · © OpenStreetMap <Info size={12} />
        </button>
        {popup && (
          <>
            <div className="scrim" onClick={() => pop('')} />
            <aside className={'popup panel ' + popup}>
              <div className="paneltitle">
                {
                  {
                    feeds: 'Traffic data',
                    layers: 'Map layers',
                    settings: 'Settings',
                    about: 'NYC Subway Simulator',
                  }[popup]
                }
                <Close onClick={() => pop('')} />
              </div>
              <div className="options">
                {popup === 'layers' &&
                  Object.entries(layers).map(([key, v]) => (
                    <Toggle key={key} checked={v} onClick={() => setLayers({ ...layers, [key]: !v })}>
                      {key === 'tracks' ? 'Tracks and entrances' : key[0].toUpperCase() + key.slice(1)}
                    </Toggle>
                  ))}
                {popup === 'settings' && (
                  <>
                    <Toggle checked={!muted} onClick={sound}>
                      Train audio
                    </Toggle>
                    <label>
                      Volume{' '}
                      <input
                        type="range"
                        value={volume}
                        onChange={(e) => {
                          setVolume(+e.target.value)
                          setMuted(false)
                        }}
                        min="0"
                        max="1"
                        step=".01"
                      />
                    </label>
                    <Toggle checked={metric} onClick={() => setMetric(!metric)}>
                      Speed in km/h
                    </Toggle>
                    <label>
                      3D graphics
                      <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                        <option value="auto">Automatic</option>
                        <option value="fine">High detail</option>
                        <option value="fast">Performance</option>
                      </select>
                    </label>
                    <SkySelect mode={sky} setMode={setSky} />
                    <CrowdSelect mode={crowds} setMode={setCrowds} />
                    <button className="row" onClick={() => pop('feeds')}>
                      <Radio size={17} />
                      Traffic data
                      <ChevronRight size={16} />
                    </button>
                    <button className="row" onClick={() => pop('about')}>
                      <Info size={17} />
                      About NYC Subway Simulator
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
                {popup === 'feeds' && (
                  <>
                    <Toggle checked={online} onClick={() => setOnline(!online)}>
                      Use live MTA data
                    </Toggle>
                    <p>
                      {trains.length} trains · {fresh.length} of 8 feeds live
                    </p>
                    {Object.entries(feeds).map(([key, ls]) => (
                      <div className="feed" key={key}>
                        {ls.replaceAll('X', 'ˣ')}
                        <span>
                          {fresh.includes(key)
                            ? Math.max(0, Math.round(time - reports[key]?.timestamp)) + 's ago'
                            : 'Schedule'}
                        </span>
                      </div>
                    ))}
                    <p>
                      Positions and speeds are estimated between stops. Missing or stale feeds use the base
                      timetable. Driving and riding start a local simulation.
                    </p>
                  </>
                )}
                {popup === 'about' && (
                  <>
                    <p className="tagline">Every line. Every station. Your train.</p>
                    <p>
                      Independent simulation. Routes and service data from MTA New York City
                      Transit. Base schedule {data.info.feed_start_date} – {data.info.feed_end_date}.
                    </p>
                    <p>
                      Equipment is representative. Trains, environments and audio are recreated. For actual
                      travel, check{' '}
                      <a href="https://www.mta.info" target="_blank" rel="noreferrer">
                        MTA
                      </a>
                      .
                    </p>
                    <p>
                      Map data ©{' '}
                      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                        OpenStreetMap contributors
                      </a>{' '}
                      via OpenFreeMap, ODbL.
                    </p>
                  </>
                )}
              </div>
            </aside>
          </>
        )}
      </main>
    </>
  )
}
loadCity().catch(console.error)
root.render(
  <div className="loading">
    <img src={asset('/mark.svg')} width="36" />
    Loading network…
  </div>,
)
Promise.all([
  unzip('/network.gz'),
  unzip('/railway.gz').catch(() => null),
  unzip('/corridors.gz').catch(() => null),
  unzip('/survey.gz').catch(() => null),
])
  .then(([raw, railway, corridors, survey]) => {
    const data = prepare({ ...raw, corridors, survey }, railway)
    connectInfrastructure(data)
    root.render(<App data={data} />)
  })
  .catch(() =>
    root.render(
      <div className="loading">
        Network unavailable <button onClick={() => location.reload()}>Reload</button>
      </div>,
    ),
  )
