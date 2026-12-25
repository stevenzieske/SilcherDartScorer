'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { findLan, isLanPeer, mdnsAnswer } = require('./network')

const v4 = (address, cidr, internal = false) => ({ family: 'IPv4', address, cidr, internal })
const interfaces = {
    lo: [v4('127.0.0.1', '127.0.0.1/8', true)],
    wt0: [v4('100.64.0.2', '100.64.0.2/16')],
    'br-abc': [v4('172.18.0.1', '172.18.0.1/16')],
    wlan0: [v4('10.0.10.25', '10.0.10.25/24')],
}

test('the LAN address skips VPN, Docker and loopback', () => {
    assert.strictEqual(findLan(interfaces).address, '10.0.10.25')
    assert.strictEqual(findLan({ lo: interfaces.lo, wt0: interfaces.wt0 }), null)
})

test('only another device in the LAN counts as reaching the app', () => {
    assert.ok(isLanPeer('10.0.10.40', interfaces))
    assert.ok(isLanPeer('::ffff:10.0.10.40', interfaces))
    for (const own of ['127.0.0.1', '::1', '10.0.10.25', '172.18.0.3', '100.64.0.9', undefined]) {
        assert.ok(!isLanPeer(own, interfaces), String(own))
    }
})

test('mDNS gives the address, and says there is no IPv6 or HTTPS record', () => {
    const ask = (type, name = 'darts.local') => mdnsAnswer([{ type, name }], 'darts.local', '10.0.10.25')

    assert.strictEqual(ask('A').answers[0].data, '10.0.10.25')
    for (const type of ['AAAA', 'UNKNOWN_65']) { // 65 is HTTPS; an iPhone asks for all three
        const { answers, additionals } = ask(type)
        assert.deepStrictEqual(answers[0].data.rrtypes, ['A'])
        assert.strictEqual(answers[0].type, 'NSEC')
        assert.strictEqual(additionals[0].data, '10.0.10.25')
    }
    assert.strictEqual(ask('A', 'Darts.local').answers[0].type, 'A')
    assert.strictEqual(ask('PTR'), null)
    assert.strictEqual(ask('A', 'printer.local'), null)
})
