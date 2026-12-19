/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from 'chai'
import { ServerAPI } from '@signalk/server-api'
import { VenusToSignalK } from '../src/venusToDeltas'

// dbus-lynx-cells publishes the cells of a Lynx Smart BMS as its own service,
// with the DeviceInstance of that BMS
const SERVICE = 'com.victronenergy.lynxcells.socketcan_vecan0_vi1_uc314197'

function converter() {
  const vsk = new VenusToSignalK(
    { getSelfPath: (_path: string) => undefined } as ServerAPI,
    {},
    {},
    () => {}
  )
  return (path: string, value: any) => {
    const updates: any[] = vsk
      .toDelta({ path, value, senderName: SERVICE, instanceName: '1' })
      .flatMap((delta) => delta.updates)
    return {
      values: updates.flatMap((u) => u.values || []),
      units: updates.flatMap((u) => u.meta || [])[0]?.value.units
    }
  }
}

describe('dbus-lynx-cells service', () => {
  const B = 'electrical.batteries.1'
  const cases: [string, any, string, any, string | undefined][] = [
    ['/System/MinCellVoltage', 3.31, `${B}.cell.voltage.min`, 3.31, 'V'],
    [
      '/System/MaxCellTemperature',
      15,
      `${B}.cell.temperature.max`,
      288.15,
      'K'
    ],
    ['/System/NrOfBatteries', 2, `${B}.numberOfBatteries`, 2, undefined],
    [
      '/Battery/2/Cell/4/Voltage',
      3.31,
      `${B}.battery.2.cell.4.voltage`,
      3.31,
      'V'
    ],
    [
      '/Battery/1/Capacity',
      200,
      `${B}.battery.1.capacity.nominalCharge`,
      720000,
      'C'
    ],
    ['/Battery/1/Voltage', 13.26, `${B}.battery.1.voltage`, 13.26, 'V'],
    ['/Battery/1/Current', 0.5, `${B}.battery.1.current`, 0.5, 'A'],
    ['/Battery/1/Temperature', 15, `${B}.battery.1.temperature`, 288.15, 'K'],
    [
      '/Battery/1/Serial',
      '12v Bat 1',
      `${B}.battery.1.name`,
      '12v Bat 1',
      undefined
    ],
    ['/Battery/1/Status', 1, `${B}.battery.1.statusNumber`, 1, undefined]
  ]

  cases.forEach(([venusPath, venusValue, path, value, units]) => {
    it(`${venusPath} -> ${path}`, () => {
      const result = converter()(venusPath, venusValue)
      expect(result.values).to.have.length(1)
      expect(result.values[0].path).to.equal(path)
      if (typeof value === 'number') {
        expect(result.values[0].value).to.be.closeTo(value, 1e-6)
      } else {
        expect(result.values[0].value).to.equal(value)
      }
      expect(result.units).to.equal(units)
    })
  })

  it('keeps the BMS from sending null over the cell values', () => {
    const vsk = new VenusToSignalK(
      { getSelfPath: (_path: string) => undefined } as ServerAPI,
      {},
      {},
      () => {}
    )
    const send = (senderName: string, value: any) =>
      vsk
        .toDelta({
          path: '/System/MinCellVoltage',
          value,
          senderName,
          instanceName: '1'
        })
        .flatMap((delta) => delta.updates)
        .flatMap((u: any) => u.values || [])
    const BMS = 'com.victronenergy.battery.socketcan_vecan0_vi1_uc314197'

    expect(send(SERVICE, 3.31)).to.have.length(1)
    // the BMS leaves the path empty
    expect(send(BMS, [])).to.deep.equal([])
    expect(send(BMS, null)).to.deep.equal([])
    // a sender that had a value can still clear it
    expect(send(SERVICE, null)).to.deep.equal([
      { path: 'electrical.batteries.1.cell.voltage.min', value: null }
    ])
  })

  it('puts nothing else from the service on the battery', () => {
    const convert = converter()
    ;[
      ['/Connected', 1],
      ['/ProductName', 'Lynx Smart BMS battery readout'],
      ['/DeviceInstance', 1],
      [
        '/Lynx/Service',
        'com.victronenergy.battery.socketcan_vecan0_vi1_uc314197'
      ],
      ['/Settings/Batteries', '210,211'],
      ['/Battery/Request/Id', 1]
    ].forEach(([path, value]) => {
      expect(
        convert(path as string, value).values,
        path as string
      ).to.deep.equal([])
    })
  })
})
