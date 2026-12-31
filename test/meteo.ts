/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from 'chai'
import { ServerAPI } from '@signalk/server-api'
import { VenusToSignalK } from '../src/venusToDeltas'

const METEO = 'com.victronenergy.meteo.ttyUSB4'

function convert(path: string, value: any, senderName = METEO) {
  const vsk = new VenusToSignalK(
    { getSelfPath: (_path: string) => undefined } as ServerAPI,
    {},
    {},
    () => {}
  )
  const updates: any[] = vsk
    .toDelta({ path, value, senderName, instanceName: '22' })
    .flatMap((delta) => delta.updates)
  return {
    value: updates.flatMap((u) => u.values || [])[0],
    units: updates.flatMap((u) => u.meta || [])[0]?.value.units
  }
}

describe('meteo (IMT solar irradiance sensor)', () => {
  const cases: [string, number, string, number, string | undefined][] = [
    ['/Irradiance', 642, 'environment.outside.irradiance', 642, 'W/m2'],
    [
      '/CellTemperature',
      34.8,
      'electrical.meteo.22.cellTemperature',
      307.95,
      'K'
    ],
    [
      '/ExternalTemperature',
      21.4,
      'environment.outside.temperature',
      294.55,
      'K'
    ],
    [
      '/ExternalTemperature2',
      10,
      'electrical.meteo.22.externalTemperature2',
      283.15,
      'K'
    ],
    ['/WindSpeed', 3.2, 'environment.wind.speedApparent', 3.2, undefined],
    ['/TodaysYield', 2, 'electrical.meteo.22.estimatedYieldToday', 7200000, 'J']
  ]

  cases.forEach(([venusPath, input, path, expected, units]) => {
    it(`${venusPath} ${input} -> ${path}`, () => {
      const result = convert(venusPath, input)
      expect(result.value.path).to.equal(path)
      expect(result.value.value).to.be.closeTo(expected, 1e-6)
      expect(result.units).to.equal(units)
    })
  })

  it('sends nothing for sensors that are not fitted', () => {
    expect(convert('/ExternalTemperature2', null).value).to.equal(undefined)
  })

  it('ignores the same paths from other services', () => {
    expect(
      convert('/Irradiance', 642, 'com.victronenergy.other.x').value
    ).to.equal(undefined)
  })
})
