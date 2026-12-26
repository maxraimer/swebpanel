import { z } from 'zod';

export const ruleActionSchema = z.enum(['allow', 'deny', 'reject', 'limit']);
export const ruleProtocolSchema = z.enum(['tcp', 'udp', 'any']);

const port = z.int().min(1).max(65535);
// "22", "80,443", "27000:27099" — what ufw accepts after "port".
export const portSpecSchema = z.string().trim().regex(/^\d{1,5}(:\d{1,5})?(,\d{1,5}(:\d{1,5})?)*$/, 'Порт, список через кому або діапазон 27000:27099')
	.refine((value) => value.split(/[,:]/).every((part) => port.safeParse(Number(part)).success), 'Порти від 1 до 65535');
export const addressSchema = z.string().trim().regex(/^(any|\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?|[0-9a-fA-F:]+(\/\d{1,3})?)$/, 'IP-адреса або мережа в нотації CIDR');

// GET /api/firewall/rules
export const firewallRuleSchema = z.object({
	// Stable id built from the rule itself (ufw numbers shift when rules change).
	id: z.string(),
	action: ruleActionSchema,
	direction: z.enum(['in', 'out']),
	port: z.string(),
	protocol: ruleProtocolSchema,
	source: z.string(),
	comment: z.string(),
	isEnabled: z.boolean(),
	ipv6: z.boolean(),
	project: z.string().optional(),
});

export const firewallStatusSchema = z.object({
	isInstalled: z.boolean(),
	isEnabled: z.boolean(),
	defaultIncoming: z.string(),
	defaultOutgoing: z.string(),
	ipv6: z.boolean(),
	version: z.string(),
	rules: z.array(firewallRuleSchema),
});

// POST /api/firewall/rules, PUT /api/firewall/rules/:id
export const firewallRuleRequestSchema = z.object({
	action: ruleActionSchema,
	direction: z.enum(['in', 'out']),
	port: portSpecSchema,
	protocol: ruleProtocolSchema,
	source: addressSchema,
	comment: z.string().trim().max(120).regex(/^[^'"\n\\]*$/, 'Без лапок і зворотної косої риски'),
	project: z.string().max(64),
	isEnabled: z.boolean(),
}).refine((rule) => rule.protocol !== 'any' || (!rule.port.includes(':') && !rule.port.includes(',')), {
	message: 'Діапазон або список портів потребує протоколу TCP або UDP',
	path: ['protocol'],
});

export const exposureSchema = z.enum(['open', 'restricted', 'local', 'blocked', 'idle']);

// GET /api/firewall/ports: listening sockets and opened ports, joined with the rules.
export const portEntrySchema = z.object({
	port: z.int(),
	protocol: z.enum(['tcp', 'udp']),
	address: z.string(),
	process: z.object({ name: z.string(), pid: z.int() }).optional(),
	project: z.string().optional(),
	user: z.string(),
	exposure: exposureSchema,
	note: z.string().optional(),
});

export const portRangeSchema = z.object({
	title: z.string(),
	from: z.int(),
	to: z.int(),
	used: z.int(),
	next: z.int().nullable(),
});

export const portsSchema = z.object({
	ports: z.array(portEntrySchema),
	ranges: z.array(portRangeSchema),
});

// GET /api/firewall/banned (fail2ban)
export const bannedSchema = z.object({
	isInstalled: z.boolean(),
	items: z.array(z.object({ ip: z.string(), jail: z.string() })),
});

export type FirewallRule = z.infer<typeof firewallRuleSchema>;
export type FirewallStatus = z.infer<typeof firewallStatusSchema>;
export type FirewallRuleRequest = z.infer<typeof firewallRuleRequestSchema>;
export type RuleAction = z.infer<typeof ruleActionSchema>;
export type Exposure = z.infer<typeof exposureSchema>;
export type PortEntry = z.infer<typeof portEntrySchema>;
export type PortRange = z.infer<typeof portRangeSchema>;
export type Ports = z.infer<typeof portsSchema>;
export type Banned = z.infer<typeof bannedSchema>;
