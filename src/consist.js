import { stock } from './network.js'

export function vehicleSpec(line) {
  const [model, cars] = stock(line)
  const small = '1234567'.includes(line[0]) || line === 'GS'
  const long = /^R(46|68)/.test(model)
  const length = small ? 15.65 : long ? 22.86 : 18.35
  return {
    model,
    cars,
    width: small ? 2.64 : 3.04,
    length,
    total: cars * length,
    doors: small ? 3 : 4,
    gangway: model === 'R211T',
  }
}
