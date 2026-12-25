'use strict'
const net = require('net')

const VIRTUAL = /^(docker|br-|veth|virbr|vboxnet|vmnet|utun|tailscale|wt|wg|tun|tap|zt|vethernet|virtualbox|vmware)/i

/** The interface other devices in the local network reach this computer on. */
function findLan(interfaces) {
    for (const [name, list] of Object.entries(interfaces)) {
        if (VIRTUAL.test(name)) continue
        const found = (list ?? []).find(i => i.family === 'IPv4' && !i.internal)
        if (found) return found
    }
    return null
}

/**
 * True for a connection from another device in the LAN. Connections from this computer prove
 * nothing: a firewall lets them through.
 * shortcut: devices in another subnet do not count; widen this if a routed network needs it
 */
function isLanPeer(remoteAddress, interfaces) {
    const lan = findLan(interfaces)
    const address = remoteAddress?.replace(/^::ffff:/, '')
    if (!lan || !address || !net.isIPv4(address)) return false
    if (Object.values(interfaces).flat().some(i => i.address === address)) return false

    const subnet = new net.BlockList()
    subnet.addSubnet(lan.address, Number(lan.cidr.split('/')[1]))
    return subnet.check(address)
}

module.exports = { findLan, isLanPeer }
