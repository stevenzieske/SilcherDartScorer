'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { ensurePins } = require('./pins')

const file = content => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pins-')), '.env')
    if (content !== undefined) fs.writeFileSync(f, content)
    return f
}

test('missing PINs are created once', () => {
    const f = file()
    const first = ensurePins(f, {})
    assert.match(first.ADMIN_PIN, /^\d{6}$/)
    assert.match(first.JUDGE_PIN, /^\d{6}$/)
    assert.deepStrictEqual(ensurePins(f, {}), first)
})

test('PINs that are set stay, and the rest of the file too', () => {
    const f = file('HOST_IP=10.0.0.1\nADMIN_PIN="4711"')
    const pins = ensurePins(f, { JUDGE_PIN: '0815' })
    assert.deepStrictEqual(pins, { ADMIN_PIN: '4711', JUDGE_PIN: '0815' })
    assert.strictEqual(fs.readFileSync(f, 'utf8'), 'HOST_IP=10.0.0.1\nADMIN_PIN="4711"')
})

test('an empty entry counts as missing', () => {
    assert.match(ensurePins(file('ADMIN_PIN=\n'), {}).ADMIN_PIN, /^\d{6}$/)
})

test('a PIN that Compose could read differently is refused', () => {
    for (const line of ['JUDGE_PIN=ab#cd', 'export JUDGE_PIN=1234567', 'JUDGE_PIN = 555555']) {
        assert.throws(() => ensurePins(file(line + '\n'), {}), /digits/, line)
    }
})
