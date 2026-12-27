import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {ipKey,networkLookup} from '../admin/networks.js'
import {compile} from '../admin/update-networks.js'

test('network feeds handle IPv6, overlaps, adjacent prefixes and reject malformed input',()=>{
  assert.equal(ipKey('::ffff:192.0.2.1'),ipKey('192.0.2.1'))
  assert.equal(ipKey('2001:db8::f'),ipKey('2001:0DB8:0:0:0:0:0:000f'))
  assert.equal(ipKey('Multiple'),null)
  const data=compile('lines','192.0.2.128/25\n192.0.2.0/25\n192.0.2.30/32\n2001:db8::/64')
  assert.deepEqual(data.ranges,[
    [ipKey('192.0.2.0'),ipKey('192.0.2.255')],
    [ipKey('2001:db8::'),ipKey('2001:db8::ffff:ffff:ffff:ffff')]
  ])
  assert.throws(()=>compile('lines','0.0.0.0/0'))
  assert.throws(()=>compile('lines','192.0.2.1/33'))
  assert.throws(()=>compile('lines','<html>'))
  assert.throws(()=>compile('lines','192.0.2.1',2))
  assert.equal(compile('csv','192.0.2.0/24,US,US-CA,City,').count,1)
  assert.equal(compile('scanner','Other text\n2001:db8::/48\nMore text').count,1)
  assert.equal(compile('aws','{"prefixes":[{"ip_prefix":"192.0.2.0/24"}],"ipv6_prefixes":[]}').count,1)
})

test('dashboard labels every matching feed, expires stale data and works without ASN files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'hamsti-network-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  let now=1750000000000
  const enrich=networkLookup(dir,()=>now)
  const rows=['192.0.2.1','192.0.2.2','2001:db8::1','2001:db8:1::1','Multiple'].map(source=>({source}))
  assert.equal(enrich(rows).lists.some(f=>f.enabled),false)
  const tor={...compile('lines','192.0.2.1'),updated:now}
  const google={...compile('json','{"prefixes":[{"ipv4Prefix":"192.0.2.0/24"},{"ipv6Prefix":"2001:db8::/64"}]}'),updated:now}
  writeFileSync(join(dir,'networks.json'),JSON.stringify({tor,google}))
  now+=61000
  assert.equal(enrich(rows).lists.filter(f=>f.enabled).length,2)
  const types=r=>r.network.matches.map(m=>m.type)
  assert.deepEqual(rows.slice(0,4).map(types),[['Tor','Bot'],['Bot'],['Bot'],[]])
  assert.equal(rows[4].network,undefined)
  now+=86400000
  enrich(rows)
  assert.deepEqual(types(rows[0]),['Bot'])
  now+=7*86400000
  enrich(rows)
  assert.deepEqual(types(rows[0]),[])
})
