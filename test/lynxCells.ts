/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from 'chai'
import { ServerAPI } from '@signalk/server-api'
import { VenusToSignalK } from '../src/venusToDeltas'

const LYNX = 'com.victronenergy.battery.socketcan_vecan0_vi9_uc141321'

function converter(senderName = LYNX) {
  const vsk = new VenusToSignalK(
    { getSelfPath: (_path: string) => undefined } as ServerAPI,
    {},
    {},
    () => {}
  )
  return (path: string, value: any) => {
    const updates: any[] = vsk
      .toDelta({ path, value, senderName, instanceName: '9' })
      .flatMap((delta) => delta.updates)
    return {
      values: updates.flatMap((u) => u.values || []),
      units: updates.flatMap((u) => u.meta || [])[0]?.value.units
    }
  }
}

describe('Lynx Smart BMS cell data', () => {
  const B = 'electrical.batteries.9'
  const cases: [string, any, string, any, string | undefined][] = [
    ['/System/MinCellVoltage', 3.31, `${B}.cell.voltage.min`, 3.31, 'V'],
    ['/System/MaxCellVoltage', 3.33, `${B}.cell.voltage.max`, 3.33, 'V'],
    [
      '/System/MinVoltageCellId',
      'HPB02#03',
      `${B}.cell.voltage.minId`,
      'HPB02#03',
      undefined
    ],
    [
      '/System/MaxVoltageCellId',
      'HPB01#04',
      `${B}.cell.voltage.maxId`,
      'HPB01#04',
      undefined
    ],
    [
      '/System/MinCellTemperature',
      10,
      `${B}.cell.temperature.min`,
      283.15,
      'K'
    ],
    [
      '/System/MaxCellTemperature',
      10,
      `${B}.cell.temperature.max`,
      283.15,
      'K'
    ],
    [
      '/System/MinTemperatureCellId',
      'HPB03#01',
      `${B}.cell.temperature.minId`,
      'HPB03#01',
      undefined
    ],
    [
      '/System/MaxTemperatureCellId',
      'HPB07#02',
      `${B}.cell.temperature.maxId`,
      'HPB07#02',
      undefined
    ],
    [
      '/History/MinimumCellVoltage',
      3.19,
      `${B}.cell.voltage.lowest`,
      3.19,
      'V'
    ],
    [
      '/History/MaximumCellVoltage',
      3.64,
      `${B}.cell.voltage.highest`,
      3.64,
      'V'
    ],
    ['/System/NrOfBatteries', 4, `${B}.numberOfBatteries`, 4, undefined],
    ['/System/NrOfCellsPerBattery', 4, `${B}.cellsPerBattery`, 4, undefined],
    ['/System/BatteriesParallel', 2, `${B}.batteriesParallel`, 2, undefined],
    ['/System/BatteriesSeries', 2, `${B}.batteriesSeries`, 2, undefined],
    ['/Balancer/Status', 1, `${B}.bms.balancerStatus`, 1, undefined],
    ['/Capacity', 400, `${B}.capacity.nominalCharge`, 1440000, 'C'],
    [
      '/Battery/2/Capacity',
      200,
      `${B}.battery.2.capacity.nominalCharge`,
      720000,
      'C'
    ],
    [
      '/Battery/2/Cell/3/Voltage',
      3.32,
      `${B}.battery.2.cell.3.voltage`,
      3.32,
      'V'
    ],
    [
      '/Battery/4/Cell/1/Temperature',
      10,
      `${B}.battery.4.cell.1.temperature`,
      283.15,
      'K'
    ]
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

  it('keeps cells and batteries apart', () => {
    const convert = converter()
    convert('/Battery/1/Cell/1/Voltage', 3.3)
    expect(convert('/Battery/1/Cell/2/Voltage', 3.4).values[0].path).to.equal(
      'electrical.batteries.9.battery.1.cell.2.voltage'
    )
    expect(convert('/Battery/2/Cell/1/Voltage', 3.5).values[0].path).to.equal(
      'electrical.batteries.9.battery.2.cell.1.voltage'
    )
  })

  it('sends nothing for a cell the BMS leaves empty', () => {
    expect(converter()('/Battery/1/Cell/1/Voltage', []).values).to.deep.equal(
      []
    )
  })

  it('ignores the same paths on other services', () => {
    const convert = converter('com.victronenergy.system')
    expect(convert('/System/MinCellVoltage', 3.3).values).to.deep.equal([])
    expect(convert('/Battery/1/Cell/1/Voltage', 3.3).values).to.deep.equal([])
    expect(convert('/Capacity', 400).values).to.deep.equal([])
  })

  it('still maps tank capacity', () => {
    const vsk = new VenusToSignalK(
      { getSelfPath: (_path: string) => undefined } as ServerAPI,
      {},
      {},
      () => {}
    )
    const values = vsk
      .toDelta({
        path: '/Capacity',
        value: 0.2,
        senderName: 'com.victronenergy.tank.ttyUSB0',
        instanceName: '20',
        fluidType: 1
      } as any)
      .flatMap((d) => d.updates)
      .flatMap((u: any) => u.values || [])
    expect(values.map((v: any) => v.path)).to.deep.equal([
      'tanks.freshWater.20.capacity'
    ])
  })
})
