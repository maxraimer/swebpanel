import { coversPort, mergeFamilies, parseUserRules, ruleArgs } from './ufw-rules.js';

const v4 = `
### tuple ### limit tcp 22 0.0.0.0/0 any 0.0.0.0/0 in comment=5353482028d0bed0b1d0bcd0b5d0b6d0b5d0bdd0bdd18f29
-A ufw-user-input -p tcp --dport 22 -j ufw-user-limit
### tuple ### allow tcp 5432 0.0.0.0/0 any 10.0.0.0/24 in
### tuple ### allow any 22 0.0.0.0/0 any 0.0.0.0/0 OpenSSH - in
### tuple ### deny tcp 25 0.0.0.0/0 any 0.0.0.0/0 out
### tuple ### route:allow tcp 80 0.0.0.0/0 any 0.0.0.0/0 in
`;
const v6 = `
### tuple ### limit tcp 22 ::/0 any ::/0 in comment=5353482028d0bed0b1d0bcd0b5d0b6d0b5d0bdd0bdd18f29
`;

describe('ufw rules', () => {
	it('parses tuples with comments, apps and directions', () => {
		const rules = parseUserRules(v4, false);
		expect(rules).toHaveLength(4);
		expect(rules[0]).toMatchObject({ action: 'limit', protocol: 'tcp', port: '22', source: 'any', comment: 'SSH (обмеження)' });
		expect(rules[1]).toMatchObject({ source: '10.0.0.0/24', port: '5432' });
		expect(rules[3]).toMatchObject({ action: 'deny', direction: 'out' });
	});

	it('merges the IPv6 twin of a rule from any address', () => {
		const merged = mergeFamilies(parseUserRules(v4, false), parseUserRules(v6, true));
		expect(merged).toHaveLength(4);
		expect(merged[0].ipv6).toBe(true);
		expect(merged[1].ipv6).toBe(false);
	});

	it('builds ufw arguments', () => {
		expect(ruleArgs({ action: 'allow', direction: 'in', port: '27015', protocol: 'udp', source: 'any', comment: 'cs2' }, true))
			.toEqual(['allow', 'in', 'proto', 'udp', 'from', 'any', 'to', 'any', 'port', '27015', 'comment', 'cs2']);
	});

	it('checks port specs', () => {
		expect(coversPort('80,443', 443)).toBe(true);
		expect(coversPort('27000:27099', 27015)).toBe(true);
		expect(coversPort('22', 2222)).toBe(false);
	});
});
