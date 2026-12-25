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

/**
 * The reply to an mDNS query, or null if it is not about us. The NSEC record says that only an
 * IPv4 address exists, so a client does not wait for the others (RFC 6762, section 6.1).
 */
function mdnsAnswer(questions, fqdn, ip) {
    const ours = questions.filter(q => q.name.toLowerCase() === fqdn.toLowerCase()
        && ['A', 'AAAA', 'UNKNOWN_65', 'ANY'].includes(q.type))
    if (!ours.length) return null

    const address = { name: fqdn, type: 'A', ttl: 120, flush: true, data: ip }
    const onlyIPv4 = { name: fqdn, type: 'NSEC', ttl: 120, flush: true, data: { nextDomain: fqdn, rrtypes: ['A'] } }
    return ours.some(q => q.type === 'A' || q.type === 'ANY')
        ? { answers: [address], additionals: [onlyIPv4] }
        : { answers: [onlyIPv4], additionals: [address] }
}

module.exports = { findLan, isLanPeer, mdnsAnswer }
