async () => {
  const { demoTrain, prepare, unzip } = await import('/src/network.js')
  const { Operation } = await import('/src/operation.js')
  const { buildWorld, site } = await import('/src/scene/world.js')
  const { View } = await import('/src/scene/renderer.js')
  const { buildTrain } = await import('/src/scene/train.js')
  const data = prepare(await unzip('/network.gz'), await unzip('/railway.gz'))
  data.corridors = await unzip('/corridors.gz')
  const names = new Map()
  const bytes64 = (buffer) => {
    const u = new Uint8Array(buffer)
    let result = ''
    for (let i = 0; i < u.length; i += 24576) result += btoa(String.fromCharCode(...u.subarray(i, i + 24576)))
    return result
  }
  const send = (name, buf) => upload(name, bytes64(buf))
  async function meshes(view, batch, file) {
    const mats = new Map(Array.from(view.materials.entries(), ([k, v]) => [v, k]))
    let list = [],
      instances = [],
      total = 0
    for (let mesh of batch.meshes) {
      const g = mesh.geometry
      const id = g.type + '-' + g.attributes.position.count
      if (!names.has(id)) {
        names.set(id, 1)
        const s = g.attributes,
          buf = []
        const index = g.index?.array || Array.from({ length: s.position.count }, (_, i) => i)
        for (let i of index)
          for (let key of ['position', 'normal', 'uv']) {
            const attr = s[key]
            for (let n = 0; n < attr.itemSize; n++) buf.push(attr.array[i * attr.itemSize + n])
          }
        await send(id + '.geo', new Float32Array(buf).buffer)
      }
      const image = mats.get(mesh.material),
        off = total
      const n = mesh.count
      const block = new Float32Array(n * 23)
      for (let i = 0; i < n; i++) {
        block.set(mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16), i * 23)
        block.set(mesh.instanceColor.array.subarray(i * 3, i * 3 + 3), i * 23 + 16)
        block.set(g.attributes.surface.array.subarray(i * 4, i * 4 + 4), i * 23 + 19)
      }
      list.push([id, image, off, n])
      instances.push(block)
      total += n
    }
    const all = new Float32Array(total * 23)
    let f = 0
    for (let b of instances) {
      all.set(b, f)
      f += b.length
    }
    await send(file + '.bin', all.buffer)
    return list
  }
  window.buildSet = async (line, ids) => {
    const p =
      data.byLine[line].find((p) => p.direction === 'N' && p.stops.includes(ids[0])) ||
      data.byLine[line].find((p) => p.direction === 'N')
    const sim = new Operation({ train: demoTrain(p, 0, 0), mode: 'drive', at: 0, traffic: [] })
    sim.reset(p.stops.indexOf(ids[0]))
    const v = new View(document.querySelector('#view'), sim, data, 'fine')
    v.low = false
    const path = line + '/'
    const obj = { spec: sim.spec, stations: {}, line, dest: p.dest, route: data.routes[line], batches: {} }
    for (let i = 0; i < p.stops.length; i++) {
      const id = p.stops[i]
      const loc = site(v, p.dist[i])
      obj.stations[id] = {
        name: data.stops[id][0],
        d: p.dist[i],
        kind: data.stops[id][3],
        side: loc.platform.side,
        tracks: loc.tracks,
      }
    }
    await send(path + 'track.bin', v.uniforms.track.value.image.data.buffer)
    for (let [id, batch] of Object.entries({ head: v.train, tail: v.trail, opposing: buildTrain(v, true) })) {
      obj.batches[id] = await meshes(v, batch, path + id)
      if (id === 'opposing') batch.dispose()
    }
    for (let id of ids) {
      if (!obj.stations[id]) continue
      const d = obj.stations[id].d
      const world = buildWorld(v, 4 * Math.floor((d - 20) / 4))
      obj.batches[id] = await meshes(v, world, path + id)
      world.dispose()
    }
    // Tunnel midpoints and open track between stops.
    if (line === '7')
      for (let [set, s] of Object.entries({
        river: obj.stations['723'].d + 860,
        bottle: obj.stations['723'].d + 1127,
        timing: obj.stations['725'].d - 370,
        curve: obj.stations['723'].d + 310,
        viaduct: obj.stations['716'].d - 475,
        plaza: obj.stations['718'].d - 315,
        lincoln: obj.stations['714'].d - 267,
        sunnyside: obj.stations['715'].d - 280,
        el: obj.stations['706'].d - 265,
      })) {
        const batch = buildWorld(v, Math.floor(s / 4) * 4)
        obj.batches[set] = await meshes(v, batch, path + set)
        const loc = site(v, s)
        obj.stations[set] = {
          d: s,
          kind: loc.sky ? 'Elevated' : 'Subway',
          name: set,
          side: loc.platform.side,
          tracks: loc.tracks,
        }
        batch.dispose()
      }
    if (line === '7') {
      sim.i += 1
      sim.d += 12
      sim.speed = 1.7
      sim.power = 5
      sim.applied = 1
      sim.open = false
      sim.door = 0
      v.monitor(sim)
    }
    if (line === '7')
      for (let i = 0; i <= 56; i++) {
        sim.speed = i / 2.236936
        sim.open = false
        sim.power = 1
        sim.applied = 1
        v.dashboard(sim)
        await upload('mph/' + i + '.png', v.images.get('instrument').image.toDataURL().split(',')[1])
      }
    for (let [name, img] of v.images.entries()) {
      if (img.image instanceof HTMLCanvasElement)
        await upload(path + name + '.png', img.image.toDataURL().split(',')[1])
    }
    v.dispose()
    return obj
  }
}
