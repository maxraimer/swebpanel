import { delay, http, HttpResponse } from 'msw';
import { backupScheduleSchema, createBackupRequestSchema } from 'swebpanel-shared';
import type { Backup, BackupSchedule } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';
import { startJob } from './jobs';

const day = 86_400_000;
const at = (daysAgo: number, hour = 3) => {
	const date = new Date(Date.now() - daysAgo * day);
	date.setHours(hour, 0, 0, 0);
	return date.toISOString();
};
const id = (iso: string) => iso.slice(0, 19).replace(/:/g, '-');

const backups: Backup[] = [0, 1, 2, 3, 4, 5, 6].map((daysAgo) => {
	const startedAt = at(daysAgo);
	const isFailed = daysAgo === 3;
	return { id: id(startedAt), startedAt, duration: isFailed ? null : 230 + daysAgo * 7, size: isFailed ? null : 1.2e9 - daysAgo * 3e7, includesFiles: true, includesDatabases: true, isScheduled: daysAgo !== 5, state: isFailed ? 'failed' : 'done', error: isFailed ? 'Дамп PostgreSQL: pg_dumpall: error: connection to server failed' : null, jobId: null };
});

let schedule: BackupSchedule = { isEnabled: true, time: '03:00', keepDays: 14, includeFiles: true, includeDatabases: true };

function nextRun(): string | null {
	if (!schedule.isEnabled) {
		return null;
	}
	const [hours, minutes] = schedule.time.split(':').map(Number);
	const next = new Date();
	next.setHours(hours, minutes, 0, 0);
	if (next.getTime() <= Date.now()) {
		next.setDate(next.getDate() + 1);
	}
	return next.toISOString();
}

export const backupsHandlers = [
	http.get('/api/backups', async () => {
		await delay(400);
		return requireSession() ?? HttpResponse.json({ backups, schedule, nextRun: nextRun(), directory: '/var/backups/swebpanel', disk: { free: 41e9, total: 80e9 }, paths: ['/var/www', '/srv', '/etc/nginx', '/etc/letsencrypt', '/etc/php', 'дампи PostgreSQL і MySQL', 'база панелі'] });
	}),
	http.post('/api/backups', async ({ request }) => {
		const denied = requireElevation('Створити резервну копію');
		if (denied) {
			return denied;
		}
		const body = createBackupRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Оберіть файли, бази або обидва');
		}
		const startedAt = new Date().toISOString();
		const backup: Backup = { id: id(startedAt), startedAt, duration: null, size: null, includesFiles: body.data.includeFiles, includesDatabases: body.data.includeDatabases, isScheduled: false, state: 'running', error: null, jobId: null };
		backups.unshift(backup);
		backup.jobId = startJob('Резервна копія', ['Підготувати теку', 'Дамп PostgreSQL', 'Дамп MySQL', 'База панелі', 'Архів', 'Прибрати старі копії'], {
			link: '/backups',
			onDone: () => Object.assign(backup, { state: 'done', duration: 4, size: 1.21e9 }),
		});
		return HttpResponse.json({ jobId: backup.jobId }, { status: 202 });
	}),
	http.put('/api/backups/schedule', async ({ request }) => {
		const denied = requireElevation('Змінити розклад резервних копій');
		if (denied) {
			return denied;
		}
		const body = backupScheduleSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		schedule = body.data;
		return new HttpResponse(null, { status: 204 });
	}),
	http.post('/api/backups/:id/download', ({ params }) => requireElevation(`Завантажити резервну копію ${String(params.id)}`) ?? HttpResponse.json({ url: `/api/backups/${String(params.id)}/download?token=mock` })),
	http.post('/api/backups/:id/restore', ({ params }) => {
		const denied = requireElevation(`Відновити сервер з копії ${String(params.id)}`);
		if (denied) {
			return denied;
		}
		return HttpResponse.json({ jobId: startJob(`Відновлення копії ${String(params.id)}`, ['Файли', 'Розпакувати дампи', 'PostgreSQL', 'MySQL', 'Перезавантажити nginx'], { link: '/backups' }) }, { status: 202 });
	}),
	http.delete('/api/backups/:id', async ({ params }) => {
		const denied = requireElevation(`Видалити резервну копію ${String(params.id)}`);
		if (denied) {
			return denied;
		}
		await delay(300);
		const index = backups.findIndex((backup) => backup.id === params.id);
		if (index !== -1) {
			backups.splice(index, 1);
		}
		return new HttpResponse(null, { status: 204 });
	}),
];
