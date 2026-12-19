/* eslint-disable @typescript-eslint/no-explicit-any */
import { expect } from 'chai'
import { ServerAPI } from '@signalk/server-api'
import { VenusToSignalK } from '../src/venusToDeltas'

const LYNX = 'com.victronenergy.battery.socketcan_vecan0_vi9_uc141321'
const B = 'electrical.batteries.9'

// Remembers what was sent, so notifications can see their previous state
function converter(senderName = LYNX) {
  const store: { [path: string]: any } = {}
  const vsk = new VenusToSignalK(
    {
      getSelfPath: (path: string) =>
        path in store ? { value: store[path] } : undefined
    } as ServerAPI,
    {},
    {},
    () => {}
  )
  return (path: string, value: any) => {
    const values: any[] = vsk
      .toDelta({ path, value, senderName, instanceName: '9' })
      .flatMap((delta) => delta.updates)
      .flatMap((u: any) => u.values || [])
    values.forEach((v) => (store[v.path] = v.value))
    return values
  }
}

describe('Lynx distributors and fuses', () => {
  it('maps the distributor status', () => {
    expect(converter()('/Distributor/A/Status', 2)).to.deep.equal([
      { path: `${B}.distributor.A.status`, value: 'no power on busbar' },
      { path: `${B}.distributor.A.statusNumber`, value: 2 }
    ])
  })

  it('numbers fuses from 1, as the GX does', () => {
    const convert = converter()
    expect(convert('/Distributor/B/Fuse/0/Name', 'Scotty')).to.deep.equal([
      { path: `${B}.distributor.B.fuse.1.name`, value: 'Scotty' }
    ])
    expect(convert('/Distributor/C/Fuse/3/Status', 2)).to.deep.equal([
      { path: `${B}.distributor.C.fuse.4.status`, value: 'ok' },
      { path: `${B}.distributor.C.fuse.4.statusNumber`, value: 2 }
    ])
    expect(convert('/Distributor/A/Fuse/0/Status', 1)[0].value).to.equal(
      'not used'
    )
  })

  it('raises and clears a blown fuse, naming the fuse', () => {
    const convert = converter()
    const path = `notifications.${B}.distributor.B.fuse.4.blown`
    convert('/Distributor/B/Fuse/3/Name', 'Winches')
    expect(convert('/Distributor/B/Fuse/3/Alarms/Blown', 0)).to.deep.equal([])
    expect(convert('/Distributor/B/Fuse/3/Alarms/Blown', 2)).to.deep.equal([
      {
        path,
        value: {
          state: 'alarm',
          message: 'Fuse blown: Winches (distributor B, fuse 4)',
          method: ['visual', 'sound']
        }
      }
    ])
    expect(convert('/Distributor/B/Fuse/3/Alarms/Blown', 0)).to.deep.equal([
      {
        path,
        value: {
          state: 'normal',
          message: 'Fuse blown: Winches (distributor B, fuse 4)'
        }
      }
    ])
  })

  it('raises a lost distributor connection', () => {
    expect(
      converter()('/Distributor/A/Alarms/ConnectionLost', 2)
    ).to.deep.equal([
      {
        path: `notifications.${B}.distributor.A.connectionLost`,
        value: {
          state: 'alarm',
          message: 'Lynx distributor A connection lost',
          method: ['visual', 'sound']
        }
      }
    ])
  })

  it('raises Smart Lithium errors as alarms', () => {
    const convert = converter()
    expect(convert('/Errors/SmartLithium/NrOfBatteries', 1)).to.deep.equal([
      {
        path: `notifications.${B}.smartLithium.numberOfBatteries`,
        value: {
          state: 'alarm',
          message: 'Smart Lithium error: number of batteries',
          method: ['visual', 'sound']
        }
      }
    ])
    expect(
      convert('/Errors/SmartLithium/InvalidConfiguration', 1)[0].path
    ).to.equal(`notifications.${B}.smartLithium.invalidConfiguration`)
  })

  it('ignores the same paths on other services', () => {
    const convert = converter('com.victronenergy.system')
    expect(convert('/Distributor/A/Status', 1)).to.deep.equal([])
    expect(convert('/Distributor/A/Fuse/0/Alarms/Blown', 2)).to.deep.equal([])
    expect(convert('/Errors/SmartLithium/Voltage', 1)).to.deep.equal([])
  })
})
