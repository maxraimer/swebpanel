import { TbCalendarTime, TbCloud, TbDatabase, TbDots, TbDownload, TbFolder, TbPlayerPlay, TbRestore, TbServer } from 'react-icons/tb';

// Static mock data: the page is design-only for now, there is no backend connection yet.
type BackupStatus = 'success' | 'failed' | 'running';

interface Backup {
	id: number;
	date: string;
	kind: 'full' | 'incremental';
	includesFiles: boolean;
	includesDatabases: boolean;
	size?: string;
	duration?: string;
	storage: 'local' | 's3';
	status: BackupStatus;
	progress?: number;
}

const backups: Backup[] = [
	{ id: 9, date: '16.12.2026 17:04', kind: 'incremental', includesFiles: true, includesDatabases: true, storage: 's3', status: 'running', progress: 64 },
	{ id: 8, date: '16.12.2026 03:00', kind: 'incremental', includesFiles: true, includesDatabases: true, size: '1.2 ГБ', duration: '4 хв 12 с', storage: 's3', status: 'success' },
	{ id: 7, date: '15.12.2026 03:00', kind: 'incremental', includesFiles: true, includesDatabases: true, size: '980 МБ', duration: '3 хв 48 с', storage: 's3', status: 'success' },
	{ id: 6, date: '14.12.2026 03:00', kind: 'full', includesFiles: true, includesDatabases: true, size: '18.4 ГБ', duration: '41 хв', storage: 's3', status: 'success' },
	{ id: 5, date: '13.12.2026 03:00', kind: 'incremental', includesFiles: true, includesDatabases: true, storage: 's3', status: 'failed' },
	{ id: 4, date: '12.12.2026 03:00', kind: 'incremental', includesFiles: true, includesDatabases: true, size: '1.1 ГБ', duration: '4 хв 02 с', storage: 's3', status: 'success' },
	{ id: 3, date: '10.12.2026 22:15', kind: 'full', includesFiles: false, includesDatabases: true, size: '2.3 ГБ', duration: '6 хв 30 с', storage: 'local', status: 'success' },
	{ id: 2, date: '07.12.2026 03:00', kind: 'full', includesFiles: true, includesDatabases: true, size: '18.1 ГБ', duration: '39 хв', storage: 's3', status: 'success' },
];

const statusView: Record<BackupStatus, { label: string; badge: string }> = {
	success: { label: 'Успішно', badge: 'badge-success' },
	failed: { label: 'Помилка', badge: 'badge-error' },
	running: { label: 'Виконується', badge: 'badge-info' },
};

const stats = [
	{ title: 'Остання копія', value: 'Сьогодні, 03:00', description: 'Успішно, 1.2 ГБ', tone: 'text-success' },
	{ title: 'Наступна за розкладом', value: 'Завтра, 03:00', description: 'Щодня, повна — щонеділі', tone: '' },
	{ title: 'Займають місця', value: '42.7 ГБ', description: 'з 100 ГБ у сховищі S3', tone: '' },
	{ title: 'Зберігаються', value: '14 днів', description: 'старші видаляються автоматично', tone: '' },
];

function BackupStatusCell({ backup }: { backup: Backup }) {
	if (backup.status === 'running') {
		return (
			<div className="flex items-center gap-2">
				<progress className="progress progress-info w-20" value={backup.progress} max={100} />
				<span className="text-xs tabular-nums text-info">
					{backup.progress}
					%
				</span>
			</div>
		);
	}
	const view = statusView[backup.status];
	return <span className={`badge badge-soft badge-sm ${view.badge}`}>{view.label}</span>;
}

function BackupRow({ backup }: { backup: Backup }) {
	const isDone = backup.status === 'success';

	return (
		<tr className={`group ${backup.status === 'failed' ? 'bg-error/5' : 'hover:bg-base-content/5'}`}>
			<td className="tabular-nums">{backup.date}</td>
			<td>
				<span className={`badge badge-sm ${backup.kind === 'full' ? 'badge-primary badge-soft' : 'badge-ghost'}`}>{backup.kind === 'full' ? 'Повна' : 'Інкрементна'}</span>
			</td>
			<td>
				<div className="flex items-center gap-2 text-base-content/60">
					{backup.includesFiles && <TbFolder className="size-4" title="Файли" />}
					{backup.includesDatabases && <TbDatabase className="size-4" title="Бази даних" />}
				</div>
			</td>
			<td className="text-right tabular-nums text-base-content/70">{backup.size ?? '—'}</td>
			<td className="tabular-nums text-base-content/70">{backup.duration ?? '—'}</td>
			<td>
				<span className="flex items-center gap-2 text-base-content/70">
					{backup.storage === 's3' ? <TbCloud className="size-4" /> : <TbServer className="size-4" />}
					{backup.storage === 's3' ? 'S3' : 'Локально'}
				</span>
			</td>
			<td>
				<BackupStatusCell backup={backup} />
			</td>
			<td>
				<div className="flex justify-end gap-1">
					<button className="btn btn-neutral btn-xs" disabled={!isDone} aria-label={`Відновити копію від ${backup.date}`}>
						<TbRestore className="size-3.5" />
						Відновити
					</button>
					<button className="btn btn-neutral btn-xs btn-square" disabled={!isDone} aria-label={`Завантажити копію від ${backup.date}`} title="Завантажити">
						<TbDownload className="size-3.5" />
					</button>
					<button className="btn btn-ghost btn-xs btn-square" aria-label={`Інші дії для копії від ${backup.date}`} title="Інші дії">
						<TbDots className="size-3.5" />
					</button>
				</div>
			</td>
		</tr>
	);
}

export default function BackupsPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4 min-h-0">
			<div className="stats stats-vertical md:stats-horizontal shrink-0 bg-base-300 border border-base-content/10">
				{stats.map((stat) => (
					<div key={stat.title} className="stat py-3">
						<div className="stat-title">{stat.title}</div>
						<div className="stat-value text-xl">{stat.value}</div>
						<div className={`stat-desc ${stat.tone}`}>{stat.description}</div>
					</div>
				))}
			</div>

			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<span className="px-2 text-sm font-semibold">Історія копій</span>

					<button className="btn btn-neutral btn-sm ml-auto">
						<TbCalendarTime className="size-4" />
						Розклад
					</button>
					<button className="btn btn-primary btn-sm">
						<TbPlayerPlay className="size-4" />
						Створити копію зараз
					</button>
				</div>

				<div className="flex-1 min-h-0 overflow-auto">
					<table className="table table-sm table-pin-rows">
						<thead>
							<tr className="bg-base-300 text-base-content/50">
								<th>Дата</th>
								<th>Тип</th>
								<th>Вміст</th>
								<th className="text-right">Розмір</th>
								<th>Тривалість</th>
								<th>Сховище</th>
								<th>Стан</th>
								<th className="w-48" />
							</tr>
						</thead>
						<tbody>
							{backups.map((backup) => <BackupRow key={backup.id} backup={backup} />)}
						</tbody>
					</table>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{backups.length}
						{' копій'}
					</span>
					<span className="ml-auto">restic 0.17.3</span>
					<span>s3://backups-example/server-01</span>
				</footer>
			</div>
		</div>
	);
}
