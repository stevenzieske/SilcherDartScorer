'use strict'
// Runs before `pnpm start`: the app gets its own PINs instead of a default everyone knows.
const fs = require('fs')
const path = require('path')
const { randomInt } = require('crypto')

/** The PINs Docker Compose will use (the environment wins over .env); missing ones are added to the file. */
function ensurePins(file, env) {
    let content = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    const pins = {}
    for (const key of ['ADMIN_PIN', 'JUDGE_PIN']) {
        // The last entry counts, as in Compose
        const line = [...content.matchAll(new RegExp(`^.*\\b${key}\\s*=(.*)$`, 'gm'))].filter(m => !m[0].trimStart().startsWith('#')).at(-1)
        // Anything but plain digits could be read differently here and by Compose
        if (!env[key] && line && line[1].trim() && !new RegExp(`^${key}=(["']?)\\d+\\1\\s*$`).test(line[0])) {
            throw new Error(`${key} in .env must be written as ${key}= followed by digits only`)
        }
        const set = env[key] || line?.[1].replace(/["'\s]/g, '')
        pins[key] = set || String(randomInt(1_000_000)).padStart(6, '0')
        if (!set) {
            content += `${content && !content.endsWith('\n') ? '\n' : ''}${key}=${pins[key]}\n`
            fs.writeFileSync(file, content, { mode: 0o600 })
        }
    }
    return pins
}

module.exports = { ensurePins }

if (require.main === module) {
    const { ADMIN_PIN, JUDGE_PIN } = ensurePins(path.join(__dirname, '../../.env'), process.env)
    console.log(`\nAdmin PIN: ${ADMIN_PIN}\nJudge PIN: ${JUDGE_PIN}   (give this one to the judges)\n`)
    if (ADMIN_PIN === '1234') {
        console.error('The admin PIN is 1234, which everyone knows, and it can delete all data.\nChange ADMIN_PIN in .env (or delete the line to get a new one), then start again.\n')
        process.exit(1)
    }
}
