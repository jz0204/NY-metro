import React, { useMemo, useState } from 'react'
import { ArrowRight, ArrowDownToLine, ArrowUpFromLine, Shuffle, X } from 'lucide-react'
import { Badge, IconButton, number } from './main'
import { connections, estimate } from './connections'
import { title } from './network'

export default function Transfer({ data, trains, time, s, enter, close, watch }) {
  const id = s.p.stops[s.stationIndex]
  const [wait, setWait] = useState(s.away)
  const choose = (stop, train) => {
    const w = s.walker
    const same =
      stop === id && s.p.direction === train.p.direction && w.area === 'platform' && w.platform.id != null
    const pos = same
      ? {
          id: w.platform.id,
          z: w.localZ,
          fromEdge: Math.abs(w.x) - w.platform.edge,
          yaw: w.yaw,
          pitch: w.pitch,
        }
      : null
    enter(wait && train.p.stops.indexOf(stop) > 0 ? 'arrival' : 'walk', stop, train, pos)
  }
  const play = (arrive) => {
    close()
    watch(arrive)
  }
  const options = useMemo(
    () => connections(data, trains, id, time, s.train),
    [trains, id, Math.floor(time), s.train],
  )
  const services = options.filter((item) => !item.train.demo)
  const practice = options.filter((item) => item.train.demo)
  const row = ({ train, stop, arrival, code }) => {
    const direction = data.stationInfo?.[stop]?.[train.p.direction === 'N' ? 3 : 4]
    const destination = title(data.stops[stop][0])
    const description =
      stop !== id && destination !== title(data.stops[id][0])
        ? destination
        : direction && direction !== 'Last Stop'
          ? direction + ' bound'
          : train.p.direction === 'N'
            ? 'Northbound'
            : 'Southbound'
    return (
      <button className="connection" key={code} onClick={() => choose(stop, train)}>
        <Badge line={train.p.line} size={28} />
        <span>
          <strong>{train.p.dest}</strong>
          <small>
            {description}
            {!train.demo && ' · ' + number(train)}
          </small>
        </span>
        <span className="connectionTime">
          {!train.demo && estimate(arrival - time)}
          <small className={train.live ? 'fresh' : ''}>
            {train.demo ? 'Practice' : train.live ? 'Live' : 'Schedule'}
          </small>
        </span>
        <ArrowRight size={15} />
      </button>
    )
  }
  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section
        className="panel connections"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stationTransfer"
      >
        <div className="paneltitle">
          <div>
            <Shuffle size={17} /> Transfers
          </div>
          <IconButton title="Close transfers" onClick={close}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="connectionHeader">
          <Badge line={s.p.line} size={24} />
          <strong id="stationTransfer">{title(data.stops[id][0])}</strong>
        </div>
        {!s.visit && (
          <div className="platformPlay">
            {s.stationIndex > 0 && (
              <button onClick={() => play(true)}>
                <ArrowDownToLine size={15} />
                Replay arrival <kbd>R</kbd>
              </button>
            )}
            {!s.last && (
              <button onClick={() => play(false)}>
                <ArrowUpFromLine size={15} />
                Let train leave <kbd>G</kbd>
              </button>
            )}
          </div>
        )}
        <div className="departureType" role="group" aria-label="When to join a departure">
          <button aria-pressed={!wait} onClick={() => setWait(false)}>
            Meet now
          </button>
          <button aria-pressed={wait} onClick={() => setWait(true)}>
            Wait for arrival
          </button>
        </div>
        <p>
          {wait
            ? 'Wait on the platform or skip to the approach. Originating trains start here.'
            : 'Choose a train to meet it on the platform with its doors open.'}
        </p>
        <div className="connectionsList">
          {services.map(row)}
          {practice.length > 0 && <h4>{services.length ? 'Other directions' : 'Practice runs'}</h4>}
          {practice.map(row)}
          {!options.length && <p>No other departures from this platform.</p>}
        </div>
        <button className="returnPlatform" onClick={close}>
          Return to platform <kbd>Esc</kbd>
        </button>
      </section>
    </div>
  )
}
