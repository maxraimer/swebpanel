import { z } from 'zod';

export const projectKindSchema = z.enum(['node', 'php', 'static', 'docker', 'minecraft', 'cs2', 'custom']);
export const projectCategorySchema = z.enum(['web', 'game', 'docker']);
export const projectStateSchema = z.enum(['running', 'stopped', 'failed', 'static']);

export const projectNameSchema = z.string()
	.regex(/^[a-z][a-z0-9-]{1,30}$/, 'Малі латинські літери, цифри й дефіс, 2–31 символ, на початку — літера');

// A start command goes to systemd's ExecStart as is: no shell, so no quotes, $, ;, | or %.
export const commandSchema = z.string().trim().max(300)
	.regex(/^([\w@+=:,./-][\w@+=:,./ -]*)?$/, 'Команда без лапок, $, ;, |, % — як у ExecStart (наприклад, npm run start)');

export const projectPortSchema = z.object({ port: z.int().min(1).max(65535), protocol: z.enum(['tcp', 'udp']), isPublic: z.boolean() });

export const projectSchema = z.object({
	name: z.string(),
	kind: projectKindSchema,
	category: projectCategorySchema,
	title: z.string(),
	state: projectStateSchema,
	user: z.string(),
	directory: z.string(),
	unit: z.string().nullable(),
	ports: z.array(projectPortSchema),
	domains: z.array(z.string()),
	repo: z.string().nullable(),
	branch: z.string(),
	lastDeploy: z.object({ commit: z.string(), at: z.iso.datetime() }).nullable(),
	resources: z.object({ cpuSeconds: z.number(), memory: z.int() }).nullable(),
	createdAt: z.iso.datetime(),
});

export const createProjectRequestSchema = z.object({
	kind: projectKindSchema,
	name: projectNameSchema,
	repo: z.union([z.literal(''), z.string().trim().regex(/^(https:\/\/|git@)[\w.@:/~-]+$/, 'Адреса https://… або git@…')]),
	branch: z.string().trim().regex(/^[\w./-]{1,100}$/, 'Невірна гілка'),
	startCommand: commandSchema,
	buildCommand: commandSchema,
	compose: z.string().max(50_000),
	domain: z.union([z.literal(''), z.string().trim().toLowerCase().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Невірне ім\'я домену')]),
	https: z.boolean(),
	port: z.int().min(1024).max(65535),
	openFirewall: z.boolean(),
	memoryMb: z.union([z.literal(0), z.literal(1024), z.literal(2048), z.literal(4096), z.literal(8192)]),
	cpuPercent: z.union([z.literal(0), z.literal(100), z.literal(200), z.literal(400)]),
	autostart: z.boolean(),
	game: z.object({
		serverName: z.string().trim().max(100).regex(/^[^"\n\\]*$/, 'Без лапок і переносів'),
		maxPlayers: z.int().min(1).max(128),
		map: z.string().trim().regex(/^[\w-]{0,64}$/, 'Лише латиниця, цифри, «_» і «-»'),
		token: z.string().trim().regex(/^[A-Fa-f0-9]{0,64}$/, 'Токен GSLT — 32 шістнадцяткові символи'),
	}),
}).superRefine((value, context) => {
	if ((value.kind === 'node' || value.kind === 'custom') && value.startCommand === '') {
		context.addIssue({ code: 'custom', path: ['startCommand'], message: 'Вкажіть команду запуску' });
	}
	if (value.kind === 'docker' && value.compose.trim() === '' && value.repo === '') {
		context.addIssue({ code: 'custom', path: ['compose'], message: 'Вставте compose.yaml або вкажіть репозиторій' });
	}
});

export const projectSuggestionSchema = z.object({
	ports: z.record(projectCategorySchema, z.int().nullable()),
	installed: z.object({ node: z.boolean(), php: z.boolean(), docker: z.boolean(), java: z.boolean(), steamcmd: z.boolean(), nginx: z.boolean(), git: z.boolean() }),
});

export type Project = z.infer<typeof projectSchema>;
export type ProjectKind = z.infer<typeof projectKindSchema>;
export type ProjectCategory = z.infer<typeof projectCategorySchema>;
export type ProjectState = z.infer<typeof projectStateSchema>;
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>;
export type ProjectSuggestion = z.infer<typeof projectSuggestionSchema>;
