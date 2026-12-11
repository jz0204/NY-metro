import { PbfReader } from 'pbf'

export const feeds = {
  irt: '1 2 3 4 5 6 6X 7 7X GS',
  ace: 'A C E H',
  bdfm: 'B D F FX M FS',
  g: 'G',
  jz: 'J Z',
  l: 'L',
  nqrw: 'N Q R W',
  si: 'SI',
}
export const feedURL = (name) =>
  'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fgtfs' + (name === 'irt' ? '' : '-' + name)

// Read only TripDescriptor, TripUpdate and VehiclePosition from GTFS-RT.
// Unspecified vehicle status means IN_TRANSIT_TO per gtfs-realtime.proto.
function trip(tag, v, p) {
  if (tag === 1) v.id = p.readString()
  if (tag === 5) v.line = p.readString()
  if (tag === 4) v.cancelled = p.readVarint() === 3
}
function event(tag, v, p) {
  if (tag === 2) v.time = p.readVarint()
}
function stop(tag, v, p) {
  if (tag === 4) v.station = p.readString().slice(0, -1)
  if (tag === 2) v.arrival = p.readMessage(event, {}).time
  if (tag === 3) v.departure = p.readMessage(event, {}).time
  if (tag === 5) v.skipped = p.readVarint() === 1
}
function update(tag, v, p) {
  if (tag === 1) p.readMessage(trip, v)
  if (tag === 2) v.times.push(p.readMessage(stop, {}))
}
function vehicle(tag, v, p) {
  if (tag === 1) p.readMessage(trip, v)
  if (tag === 3) v.sequence = p.readVarint()
  if (tag === 4) v.status = p.readVarint()
  if (tag === 5) v.report = p.readVarint()
  if (tag === 7) v.stop = p.readString()
}
function entity(tag, v, p) {
  if (tag === 3) v.update = p.readMessage(update, { times: [] })
  if (tag === 4) v.vehicle = p.readMessage(vehicle, { status: 2 })
}
function feed(tag, result, p) {
  if (tag === 1)
    p.readMessage((t, r, b) => {
      if (t === 3) r.timestamp = b.readVarint()
    }, result)
  if (tag !== 2) return
  const e = p.readMessage(entity, {})
  if (e.update) result.updates.set(e.update.id, e.update)
  if (e.vehicle) result.vehicles.push(e.vehicle)
}
export function decode(bytes) {
  const info = new PbfReader(bytes).readFields(feed, { updates: new Map(), vehicles: [] })
  if (!info.timestamp) throw Error('Missing MTA timestamp')
  return info
}
export async function readFeed(name) {
  // A standalone static build can use the agency's public CORS endpoint.
  const direct = globalThis.metroAssets || import.meta.env?.MODE === 'static'
  const urls = direct ? [feedURL(name)] : ['/api/feed/' + name, feedURL(name)]
  for (const url of urls) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(9500), cache: 'no-store' })
      if (r.ok && !r.headers.get('content-type')?.includes('html')) return decode(await r.arrayBuffer())
    } catch {
      /* try direct, then fall back to the local schedule */
    }
  }
  throw Error('MTA feed unavailable')
}
