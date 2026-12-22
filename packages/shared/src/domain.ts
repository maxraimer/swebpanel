import { z } from 'zod';
import { domainNameSchema } from './nginx.js';

export const wwwModeSchema = z.enum(['none', 'redirect', 'alias']);

export const certificateSchema = z.object({
	expiresAt: z.iso.datetime(),
	issuer: z.string(),
	names: z.array(z.string()),
});

export const domainSchema = z.object({
	name: z.string(),
	// The project it serves, or null for a plain port.
	project: z.string().nullable(),
	// "порт 4000", "/var/www/docs/public"
	target: z.string(),
	www: wwwModeSchema,
	https: z.boolean(),
	hsts: z.boolean(),
	certificate: certificateSchema.nullable(),
	// Where the domain's A/AAAA records point; null — the lookup failed.
	dns: z.object({ addresses: z.array(z.string()), pointsHere: z.boolean() }).nullable(),
	nginxFile: z.string(),
});

export const domainsSchema = z.object({
	domains: z.array(domainSchema),
	serverAddresses: z.array(z.string()),
	isNginxInstalled: z.boolean(),
	isCertbotInstalled: z.boolean(),
});

export const createDomainRequestSchema = z.object({
	name: domainNameSchema,
	// '' — no project: proxy to `port` on 127.0.0.1.
	project: z.string().max(64),
	port: z.int().min(1).max(65535),
	www: wwwModeSchema,
	https: z.boolean(),
	hsts: z.boolean(),
});

export const dnsCheckSchema = z.object({
	records: z.array(z.object({ type: z.enum(['A', 'AAAA']), name: z.string(), expected: z.string(), found: z.array(z.string()), ok: z.boolean() })),
});

export type Domain = z.infer<typeof domainSchema>;
export type Domains = z.infer<typeof domainsSchema>;
export type CreateDomainRequest = z.infer<typeof createDomainRequestSchema>;
export type WwwMode = z.infer<typeof wwwModeSchema>;
export type DnsCheck = z.infer<typeof dnsCheckSchema>;
