import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, LocateFixed, Plus, Minus, X, Radio, MapPin } from 'lucide-react'
import { Badge, IconButton, number } from './main'
import { MetroMap, footPosition } from './map'
import { title, point, stateAt } from './network'
import { arrivalsAt, nextForecast } from './tracking'

const layers = { trains: true, stations: true, labels: true, streets: true }
const eta = (seconds) => (seconds <= 10 ? 'Now' : seconds < 60 ? '< 1 min' : Math.ceil(seconds / 60) + ' min')

export default function TripMap({ data, s, trafficState, time, close, enter }) {
  const surface = useRef(),
    map = useRef()
  const { trains, fresh } = trafficState
  const [detail, inspect] = useState(null)
  const [station, selectStation] = useState(null)
  const recenter = () => {
    inspect(null)
    selectStation(null)
    const m = map.current
    m.follow = true
    m.lastFollow = -1000
  }
  useEffect(() => {
    const [x, y] = footPosition(s) ?? point(s.p, s.d)
    const m = (map.current = new MetroMap(
      surface.current,
      data,
      {
        scale: () => {},
        pick: (item) => {
          if (item === s.train) {
            recenter()
            return
          }
          m.follow = false
          if (typeof item === 'string') {
            selectStation(item)
            inspect(null)
          } else {
            selectStation(null)
            inspect(item.id)
          }
        },
        dismiss: () => {
          selectStation(null)
          inspect(null)
        },
      },
      { x, y, k: 0.228 },
    ))
    m.follow = true
    return () => m.destroy()
  }, [s, data])
  useEffect(() => {
    map.current.update({ train: s.train, trains, layers, filter: null, simulation: s })
  }, [s, trains])
  const selected = detail && trains.find((t) => t.id === detail)
  const here = station || s.p.stops[s.stationIndex]
  const name = title(data.stops[here][0])
  const arrivals = station
    ? arrivalsAt(trains, station, time)
        .filter(([t]) => t.id !== s.train.id)
        .slice(0, 3)
    : []
  const onFoot = s.walker.outside
  const label = fresh.length === 8 ? 'Live' : fresh.length ? 'Mixed' : 'Schedule'
  const zoom = (n) => {
    const m = map.current,
      f = m.follow
    m.zoom(n, m.w / 2, m.h / 2)
    m.follow = f
  }
  return (
    <aside className="tripMap glass" aria-label="Onboard map">
      <header>
        <strong>
          {(detail || station) && (
            <button onClick={recenter} title="My train">
              <ArrowLeft size={15} />
            </button>
          )}
          Traffic
        </strong>
        <span className={'tripMapStatus ' + label}>
          <Radio size={13} />
          {label}
        </span>
        <IconButton title={onFoot ? 'Center on me' : 'Center on my train'} onClick={recenter}>
          <LocateFixed />
        </IconButton>
        <IconButton title="Close onboard map" onClick={close}>
          <X />
        </IconButton>
      </header>
      <div className="tripViewport">
        <canvas ref={surface} aria-label="Map of nearby trains and stations" />
        <div className="miniZoom">
          <IconButton title="Zoom in" onClick={() => zoom(1.4)}>
            <Plus />
          </IconButton>
          <IconButton title="Zoom out" onClick={() => zoom(1 / 1.4)}>
            <Minus />
          </IconButton>
        </div>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="tripCredit"
        >
          MTA · © OpenStreetMap
        </a>
      </div>
      <section>
        {selected ? (
          <>
            <div className="tripHeadline">
              <Badge line={selected.p.line} size={26} />
              <div>
                <strong>{selected.p.dest}</strong>
                <small>
                  {selected.live ? 'Live' : 'Schedule'} · Train {number(selected)} ·{' '}
                  {title(data.stops[selected.p.stops[stateAt(selected, time).i]][0])}
                </small>
              </div>
            </div>
            <div className="tripChanges">
              <button onClick={() => enter('ride', null, selected)}>Ride</button>
              <button className="primary" onClick={() => enter('drive', null, selected)}>
                Drive
              </button>
            </div>
          </>
        ) : station ? (
          <>
            <div className="tripHeadline">
              <MapPin size={16} />
              <strong>{name}</strong>
            </div>
            {!arrivals.length && <small>No other upcoming departures</small>}
            {arrivals.map(([t, when]) => (
              <button key={t.id} className="tripTransfer" onClick={() => inspect(t.id)}>
                <Badge line={t.p.line} size={19} />
                <span>{t.p.dest}</span>
                <small>{eta(when - time)}</small>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="tripHeadline">
              <Badge line={s.p.line} size={26} />
              <div>
                <small>
                  {onFoot ? 'On foot' : s.aligned ? 'At' : 'Next'} ·{' '}
                  {s.following ? 'MTA estimates' : 'Simulation'}
                </small>
                <strong>{name}</strong>
              </div>
              {s.following && !s.aligned && <b>{eta(nextForecast(s.report, s).arrival - s.clock)}</b>}
            </div>
            <small className="tripFoot">
              {detail
                ? 'This train is no longer in service.'
                : 'Select a station or another train to switch.'}
            </small>
          </>
        )}
      </section>
    </aside>
  )
}
