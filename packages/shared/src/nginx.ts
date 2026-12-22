import { z } from 'zod';

export const siteFileSchema = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,120}$/i, 'Назва файлу: латиниця, цифри, крапка, дефіс');

export const nginxSiteSchema = z.object({
	file: z.string(),
	isEnabled: z.boolean(),
	domains: z.array(z.string()),
	// Written by the panel (a domain or a project); editing it by hand works, but the panel may rewrite it.
	isManaged: z.boolean(),
});

export const nginxStatusSchema = z.object({
	isInstalled: z.boolean(),
	isRunning: z.boolean(),
	version: z.string(),
	workers: z.int(),
	sites: z.array(nginxSiteSchema),
	directory: z.string(),
});

export const nginxSiteContentSchema = z.object({ file: z.string(), content: z.string(), isEnabled: z.boolean() });

export const saveNginxSiteSchema = z.object({
	content: z.string().max(200_000),
	isEnabled: z.boolean(),
});

export const nginxTestSchema = z.object({ ok: z.boolean(), output: z.string() });

const domainName = z.string().trim().toLowerCase().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Невірне ім\'я домену');

export const siteKindSchema = z.enum(['proxy', 'static', 'php']);

export const createSiteRequestSchema = z.object({
	kind: siteKindSchema,
	domains: z.array(domainName).min(1, 'Вкажіть хоча б один домен').max(20),
	// proxy: a port on 127.0.0.1; static and php: a directory.
	port: z.int().min(1).max(65535),
	root: z.string().regex(/^\/[\w./-]*$/, 'Абсолютний шлях без пробілів'),
	https: z.boolean(),
	websocket: z.boolean(),
	maxBody: z.enum(['1m', '20m', '100m', '1g']),
	isEnabled: z.boolean(),
});

export type NginxSite = z.infer<typeof nginxSiteSchema>;
export type NginxStatus = z.infer<typeof nginxStatusSchema>;
export type NginxSiteContent = z.infer<typeof nginxSiteContentSchema>;
export type SaveNginxSite = z.infer<typeof saveNginxSiteSchema>;
export type NginxTest = z.infer<typeof nginxTestSchema>;
export type SiteKind = z.infer<typeof siteKindSchema>;
export type CreateSiteRequest = z.infer<typeof createSiteRequestSchema>;
export { domainName as domainNameSchema };
