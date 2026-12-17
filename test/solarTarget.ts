/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from 'chai'
import { ServerAPI } from '@signalk/server-api'
import { VenusToSignalK } from '../src/venusToDeltas'

function converter(options = {}) {
  const vsk = new VenusToSignalK(
    { getSelfPath: (_path: string) => undefined } as ServerAPI,
    options,
    {},
    () => {}
  )
  return (path: string, value: any) => {
    const updates: any[] = vsk
      .toDelta({
        path,
        value,
        senderName: 'com.victronenergy.system',
        instanceName: '0'
      })
      .flatMap((delta) => delta.updates)
    return {
      value: updates.flatMap((u) => u.values || [])[0],
      units: updates.flatMap((u) => u.meta || [])[0]?.value.units
    }
  }
}

describe('solar target power from systemcalc', () => {
  const cases = [
    ['/Pv/TargetPower', 'electrical.venus.totalPanelTargetPower'],
    ['/Pv/UnusedPower', 'electrical.venus.totalPanelUnusedPower'],
    ['/Pv/Charger/288/TargetPower', 'electrical.solar.288.panelTargetPower'],
    ['/Pv/Charger/288/UnusedPower', 'electrical.solar.288.panelUnusedPower']
  ]

  cases.forEach(([venusPath, path]) => {
    it(`${venusPath} -> ${path}`, () => {
      expect(converter()(venusPath, 258)).to.deep.equal({
        value: { path, value: 258 },
        units: 'W'
      })
    })
  })

  it('keeps chargers apart', () => {
    const convert = converter()
    convert('/Pv/Charger/3/TargetPower', 1)
    expect(convert('/Pv/Charger/4/TargetPower', 2).value.path).to.equal(
      'electrical.solar.4.panelTargetPower'
    )
  })

  it('uses the instance mapping of the solar charger', () => {
    const convert = converter({
      instanceMappings: [
        {
          type: 'com.victronenergy.battery',
          venusId: 288,
          signalkId: 'house'
        },
        {
          type: 'com.victronenergy.solarcharger',
          venusId: 288,
          signalkId: 'arch'
        }
      ]
    })
    expect(convert('/Pv/Charger/288/TargetPower', 1).value.path).to.equal(
      'electrical.solar.arch.panelTargetPower'
    )
  })

  it('clears unused power when the charger stops limiting', () => {
    const convert = converter()
    expect(convert('/Pv/Charger/3/UnusedPower', null).value).to.equal(undefined)
    expect(convert('/Pv/Charger/3/UnusedPower', 0).value.value).to.equal(0)
    convert('/Pv/Charger/3/UnusedPower', 258)
    expect(convert('/Pv/Charger/3/UnusedPower', null).value.value).to.equal(
      null
    )
  })
})
