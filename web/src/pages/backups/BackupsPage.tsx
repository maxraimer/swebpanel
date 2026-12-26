import { TbArchive, TbCalendarTime, TbDatabase, TbDownload, TbFolder, TbPlayerPlay, TbRestore, TbTrash } from 'react-icons/tb';
import { Link, useNavigate } from 'react-router';
import type { Backup, Backups } from 'swebpanel-shared';
import { useBackups, useCreateBackup, useDownloadBackup, useRemoveBackup, useRestoreBackup } from '../../api/backups';
import ActionsMenu from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { formatBytes, formatDateTime } from '../../utils/format';

function formatDuration(seconds: number): string {
	if (seconds < 60) {
		return `${seconds} с`;
	}
	const minutes = Math.floor(seconds / 60);
	return minutes < 60 ? `${minutes} хв ${seconds % 60} с` : `${Math.floor(minutes / 60)} год ${minutes % 60} хв`;
}

function StateCell({ backup }: { backup: Backup }) {
	if (backup.state === 'running') {
		const badge = (
			<span className="badge badge-soft badge-sm badge-info">
				<span className="loading loading-spinner loading-xs" />
				Виконується
			</span>
		);
		return backup.jobId ? <Link to={`/jobs/${backup.jobId}`}>{badge}</Link> : badge;
	}
	if (backup.state === 'failed') {
		return <span className="badge badge-soft badge-sm badge-error" title={backup.error ?? undefined}>Помилка</span>;
	}
	return <span className="badge badge-soft badge-sm badge-success">Успішно</span>;
}

function BackupRow({ backup }: { backup: Backup }) {
	const restore = useRestoreBackup();
	const download = useDownloadBackup();
	const remove = useRemoveBackup();
	const confirm = useConfirm();
	const notify = useNotify();
	const navigate = useNavigate();
	const isDone = backup.state === 'done';
	const date = formatDateTime(backup.startedAt);

	async function handleRestore() {
		const message = 'Файли проектів, конфігурації nginx і сертифікати буде перезаписано версіями з копії, бази даних — замінено дампами. Зміни, зроблені після цієї копії, буде втрачено.';
		if (await confirm({ title: `Відновити сервер з копії від ${date}?`, message, typeToConfirm: 'відновити', confirmLabel: 'Відновити' })) {
			restore.mutate(backup.id, { onSuccess: ({ jobId }) => void navigate(`/jobs/${jobId}`) });
		}
	}

	async function handleRemove() {
		if (await confirm({ title: `Видалити копію від ${date}?`, message: 'Архів буде видалено з диска назавжди.', confirmLabel: 'Видалити' })) {
			remove.mutateAsync(backup.id).then(() => notify({ type: 'success', title: 'Копію видалено' }), () => undefined);
		}
	}

	const menuItems = [{ label: 'Видалити', icon: TbTrash, isDanger: true, isDisabled: backup.state === 'running', onSelect: () => void handleRemove() }];

	return (
		<tr className={`group ${backup.state === 'failed' ? 'bg-error/5' : 'hover:bg-base-content/5'}`}>
			<td className="tabular-nums">{date}</td>
			<td>
				<span className={`badge badge-sm ${backup.isScheduled ? 'badge-ghost' : 'badge-primary badge-soft'}`}>{backup.isScheduled ? 'За розкладом' : 'Вручну'}</span>
			</td>
			<td>
				<div className="flex items-center gap-2 text-base-content/60">
					{backup.includesFiles && <TbFolder className="size-4" title="Файли" />}
					{backup.includesDatabases && <TbDatabase className="size-4" title="Бази даних" />}
				</div>
			</td>
			<td className="text-right tabular-nums text-base-content/70">{backup.size === null ? '—' : formatBytes(backup.size)}</td>
			<td className="tabular-nums text-base-content/70">{backup.duration === null ? '—' : formatDuration(backup.duration)}</td>
			<td>
				<StateCell backup={backup} />
				{backup.error && <div className="text-xs text-error/80 truncate max-w-xs" title={backup.error}>{backup.error}</div>}
			</td>
			<td>
				<div className="flex justify-end gap-1">
					<button className="btn btn-neutral btn-xs" disabled={!isDone || restore.isPending} aria-label={`Відновити копію від ${date}`} onClick={() => void handleRestore()}>
						<TbRestore className="size-3.5" />
						Відновити
					</button>
					<button className="btn btn-neutral btn-xs btn-square" disabled={!isDone || download.isPending} aria-label={`Завантажити копію від ${date}`} title="Завантажити архів" onClick={() => download.mutate(backup.id)}>
						<TbDownload className="size-3.5" />
					</button>
					<ActionsMenu label={`Інші дії для копії від ${date}`} items={menuItems} />
				</div>
			</td>
		</tr>
	);
}

function stats(data: Backups | undefined) {
	const last = data?.backups.find((backup) => backup.state !== 'running');
	const used = data?.backups.reduce((sum, backup) => sum + (backup.size ?? 0), 0) ?? 0;
	return [
		{
			title: 'Остання копія',
			value: last ? formatDateTime(last.startedAt) : '—',
			description: last ? (last.state === 'done' ? `Успішно, ${formatBytes(last.size ?? 0)}` : 'Не вдалася') : 'Копій ще немає',
			tone: last?.state === 'failed' ? 'text-error' : last ? 'text-success' : '',
		},
		{
			title: 'Наступна за розкладом',
			value: data?.nextRun ? formatDateTime(data.nextRun) : 'Вимкнено',
			description: data?.schedule.isEnabled ? `Щодня о ${data.schedule.time}` : 'Лише вручну',
			tone: data?.schedule.isEnabled === false ? 'text-warning' : '',
		},
		{
			title: 'Займають місця',
			value: formatBytes(used),
			description: data?.disk ? `вільно ${formatBytes(data.disk.free)} з ${formatBytes(data.disk.total)}` : 'диск недоступний',
			tone: '',
		},
		{
			title: 'Зберігаються',
			value: `${data?.schedule.keepDays ?? '—'} дн.`,
			description: 'старші видаляються, остання успішна лишається',
			tone: '',
		},
	];
}

export default function BackupsPage() {
	const { data, isPending, isLoadingError, error, refetch } = useBackups();
	const create = useCreateBackup();
	const navigate = useNavigate();
	const backups = data?.backups ?? [];
	const isRunning = backups.some((backup) => backup.state === 'running');

	function handleCreate() {
		const body = { includeFiles: data?.schedule.includeFiles ?? true, includeDatabases: data?.schedule.includeDatabases ?? true };
		create.mutate(body, { onSuccess: ({ jobId }) => void navigate(`/jobs/${jobId}`) });
	}

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState message={error.message} onRetry={() => void refetch()} />;
	} else if (!isPending && backups.length === 0) {
		content = <EmptyState icon={TbArchive} title="Копій ще немає" description="Створіть першу копію зараз або увімкніть розклад: панель робитиме її щодня сама." />;
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th>Дата</th>
						<th>Запуск</th>
						<th>Вміст</th>
						<th className="text-right">Розмір</th>
						<th>Тривалість</th>
						<th>Стан</th>
						<th className="w-48" />
					</tr>
				</thead>
				<tbody>
					{isPending && <SkeletonRows columns={7} />}
					{backups.map((backup) => <BackupRow key={backup.id} backup={backup} />)}
				</tbody>
			</table>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4 min-h-0">
			<div className="grid grid-cols-2 2xl:grid-cols-4 gap-4 shrink-0">
				{stats(data).map((stat) => (
					<div key={stat.title} className="min-w-0 rounded-box border border-base-content/10 bg-base-300 px-4 py-3">
						<div className="text-sm text-base-content/60">{stat.title}</div>
						<div className="mt-1 text-xl font-semibold truncate">{isPending ? <span className="skeleton h-7 w-32 inline-block" /> : stat.value}</div>
						<div className={`text-xs truncate ${stat.tone || 'text-base-content/50'}`} title={stat.description}>{stat.description}</div>
					</div>
				))}
			</div>

			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<span className="px-2 text-sm font-semibold">Історія копій</span>

					<Link to="/backups/schedule" className="btn btn-neutral btn-sm ml-auto">
						<TbCalendarTime className="size-4" />
						Розклад
					</Link>
					<button className="btn btn-primary btn-sm" disabled={isRunning || create.isPending || isPending} title={isRunning ? 'Копія вже створюється' : undefined} onClick={handleCreate}>
						<TbPlayerPlay className="size-4" />
						Створити копію зараз
					</button>
				</div>

				<div className="flex-1 min-h-0 overflow-auto">{content}</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>{`${backups.length} копій`}</span>
					<span className="ml-auto truncate" title={data?.paths.join(', ')}>{data ? `У копії: ${data.paths.join(', ')}` : ''}</span>
					<span className="font-mono">{data?.directory}</span>
				</footer>
			</div>
		</div>
	);
}
