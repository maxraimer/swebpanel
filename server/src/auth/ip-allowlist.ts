import { BlockList, isIPv4, isIPv6 } from 'node:net';

const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// Express's "trust proxy: loopback" for requests it doesn't handle (WebSocket upgrades): the
// address in X-Forwarded-For counts only when the connection itself comes from a local proxy.
export function forwardedIp(remoteAddress: string, forwardedFor: string | string[] | undefined): string {
	if (!loopback.has(remoteAddress) || forwardedFor === undefined) {
		return remoteAddress;
	}
	const chain = (Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor).split(',').map((part) => part.trim()).filter(Boolean);
	// From the right: the first address not added by a local proxy is the client.
	for (let index = chain.length - 1; index >= 0; index--) {
		if (!loopback.has(chain[index])) {
			return chain[index];
		}
	}
	return remoteAddress;
}

// "10.0.0.0/24", "203.0.113.50", "2001:db8::/32". An empty list allows everyone.
export function isIpAllowed(ip: string, allowed: string[]): boolean {
	if (allowed.length === 0) {
		return true;
	}
	const address = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
	// The panel's own machine is always allowed, so a wrong list can be fixed through an SSH tunnel.
	if (address === '127.0.0.1' || address === '::1') {
		return true;
	}
	const type = isIPv4(address) ? 'ipv4' : isIPv6(address) ? 'ipv6' : null;
	if (type === null) {
		return false;
	}
	const list = new BlockList();
	for (const entry of allowed) {
		const [network, prefix] = entry.split('/');
		const entryType = isIPv4(network) ? 'ipv4' : isIPv6(network) ? 'ipv6' : null;
		if (entryType === null) {
			continue;
		}
		if (prefix === undefined) {
			list.addAddress(network, entryType);
		} else {
			list.addSubnet(network, Number(prefix), entryType);
		}
	}
	return list.check(address, type);
}
