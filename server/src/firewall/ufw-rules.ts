import { createHash } from 'node:crypto';
import type { FirewallRuleRequest, RuleAction } from 'swebpanel-shared';

export interface UfwRule {
	action: RuleAction;
	direction: 'in' | 'out';
	port: string;
	protocol: 'tcp' | 'udp' | 'any';
	source: string;
	comment: string;
	ipv6: boolean;
}

const anyV4 = '0.0.0.0/0';
const anyV6 = '::/0';

function decodeComment(hex: string): string {
	return /^[0-9a-f]*$/i.test(hex) ? Buffer.from(hex, 'hex').toString('utf8') : hex;
}

// Rules as ufw stores them in /etc/ufw/user.rules (and user6.rules):
// "### tuple ### allow tcp 22 0.0.0.0/0 any 0.0.0.0/0 in comment=5353480a"
// fields: action proto dport dst sport src [dapp sapp] direction. Route rules and rules
// with a destination address or a source port are left out: the panel doesn't create them.
export function parseUserRules(text: string, ipv6: boolean): UfwRule[] {
	const rules: UfwRule[] = [];
	for (const line of text.split('\n')) {
		const match = /^### tuple ### (.+)$/.exec(line.trim());
		if (!match) {
			continue;
		}
		let body = match[1];
		let comment = '';
		const commentAt = body.indexOf(' comment=');
		if (commentAt !== -1) {
			comment = decodeComment(body.slice(commentAt + 9).trim());
			body = body.slice(0, commentAt);
		}
		const fields = body.split(' ');
		const direction = fields.at(-1);
		const [rawAction, protocol, dport, dst, sport, src] = fields;
		const action = rawAction.replace(/_log(-all)?$/, '');
		if (rawAction.startsWith('route:') || (direction !== 'in' && direction !== 'out')) {
			continue;
		}
		if (!['allow', 'deny', 'reject', 'limit'].includes(action) || !['tcp', 'udp', 'any'].includes(protocol)) {
			continue;
		}
		if ((dst !== anyV4 && dst !== anyV6) || sport !== 'any') {
			continue;
		}
		rules.push({
			action: action as RuleAction,
			direction,
			port: dport,
			protocol: protocol as UfwRule['protocol'],
			source: src === anyV4 || src === anyV6 ? 'any' : src,
			comment,
			ipv6,
		});
	}
	return rules;
}

// ufw writes a rule with "from any" into both files; the panel shows it once.
export function mergeFamilies(v4: UfwRule[], v6: UfwRule[]): UfwRule[] {
	const result = [...v4.map((rule) => ({ ...rule, ipv6: false }))];
	for (const rule of v6) {
		const twin = result.find((item) => item.source === 'any' && ruleId(item) === ruleId(rule));
		if (twin) {
			twin.ipv6 = true;
		} else {
			result.push({ ...rule, ipv6: true });
		}
	}
	return result;
}

export function ruleId(rule: Pick<UfwRule, 'action' | 'direction' | 'port' | 'protocol' | 'source'>): string {
	const key = [rule.action, rule.direction, rule.port, rule.protocol, rule.source].join(' ');
	return createHash('sha256').update(key).digest('hex').slice(0, 12);
}

// The ufw arguments that add (or, after "delete", remove) the rule.
// "ufw allow in proto tcp from any to any port 22 comment 'SSH'"
export function ruleArgs(rule: Omit<FirewallRuleRequest, 'project' | 'isEnabled'>, withComment: boolean): string[] {
	const args: string[] = [rule.action, rule.direction];
	if (rule.protocol !== 'any') {
		args.push('proto', rule.protocol);
	}
	args.push('from', rule.source, 'to', 'any', 'port', rule.port);
	if (withComment && rule.comment !== '') {
		args.push('comment', rule.comment);
	}
	return args;
}

// Whether a port spec ("22", "80,443", "27000:27099") covers the port.
export function coversPort(spec: string, port: number): boolean {
	return spec.split(',').some((part) => {
		const [from, to] = part.split(':').map(Number);
		return to === undefined ? from === port : port >= from && port <= to;
	});
}
