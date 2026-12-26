import { z } from 'zod';

export const backupSchema = z.object({
	id: z.string(),
	startedAt: z.iso.datetime(),
	// Seconds; null while running or after a failure.
	duration: z.number().nullable(),
	size: z.int().nullable(),
	includesFiles: z.boolean(),
	includesDatabases: z.boolean(),
	isScheduled: z.boolean(),
	state: z.enum(['running', 'done', 'failed']),
	error: z.string().nullable(),
	// The job that made it, while it is still in memory.
	jobId: z.string().nullable(),
});

export const backupScheduleSchema = z.object({
	isEnabled: z.boolean(),
	time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Час у форматі ГГ:ХХ'),
	keepDays: z.int().min(1, 'Щонайменше 1 день').max(365, 'Не більше 365 днів'),
	includeFiles: z.boolean(),
	includeDatabases: z.boolean(),
}).refine((value) => value.includeFiles || value.includeDatabases, { message: 'Оберіть файли, бази або обидва', path: ['includeFiles'] });

export const backupsSchema = z.object({
	backups: z.array(backupSchema),
	schedule: backupScheduleSchema,
	nextRun: z.iso.datetime().nullable(),
	directory: z.string(),
	// Free and total space on the disk with the backup directory.
	disk: z.object({ free: z.int(), total: z.int() }).nullable(),
	// What goes into a copy (shown on the page).
	paths: z.array(z.string()),
});

export const createBackupRequestSchema = z.object({
	includeFiles: z.boolean(),
	includeDatabases: z.boolean(),
}).refine((value) => value.includeFiles || value.includeDatabases, { message: 'Оберіть файли, бази або обидва', path: ['includeFiles'] });

export const downloadTokenSchema = z.object({ url: z.string() });

export type Backup = z.infer<typeof backupSchema>;
export type BackupSchedule = z.infer<typeof backupScheduleSchema>;
export type Backups = z.infer<typeof backupsSchema>;
export type CreateBackupRequest = z.infer<typeof createBackupRequestSchema>;
export type DownloadToken = z.infer<typeof downloadTokenSchema>;
