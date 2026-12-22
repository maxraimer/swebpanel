import { useState } from 'react';
import { TbChecks, TbDeviceFloppy, TbFileCode, TbPlus, TbRefresh, TbServer2, TbTrash } from 'react-icons/tb';
import { Link } from 'react-router';
import type { NginxSiteContent, NginxStatus, NginxTest } from 'swebpanel-shared';
import { ApiError } from '../../api/ApiError';
import { useNginx, useNginxSite, useReloadNginx, useRemoveSite, useSaveSite, useTestNginx } from '../../api/nginx';
import CodeArea from '../../components/CodeArea';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import { useSearchParam } from '../../hooks/useSearchParam';

function StatsBar({ status, onTest }: { status: NginxStatus; onTest: (result: NginxTest) => void }) {
	const test = useTestNginx();
	const reload = useReloadNginx();
	const notify = useNotify();
	const stats = [
		{ title: 'Стан', value: status.isRunning ? 'Працює' : 'Зупинено', tone: status.isRunning ? 'text-success' : 'text-error' },
		{ title: 'Версія', value: status.version, tone: '' },
		{ title: 'Воркери', value: String(status.workers), tone: '' },
		{ title: 'Сайтів', value: `${status.sites.filter((site) => site.isEnabled).length} з ${status.sites.length} увімкнено`, tone: '' },
	];

	return (
		<div className="flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 rounded-box border border-base-content/10 bg-base-300">
			{stats.map((stat) => (
				<div key={stat.title}>
					<div className="text-xs text-base-content/50">{stat.title}</div>
					<div className={`font-semibold tabular-nums ${stat.tone}`}>{stat.value}</div>
				</div>
			))}
			<div className="flex gap-2 ml-auto">
				<button className="btn btn-neutral btn-sm" disabled={test.isPending} onClick={() => test.mutate(undefined, { onSuccess: onTest })}>
					{test.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbChecks className="size-4" />}
					Перевірити конфігурацію
				</button>
				<button className="btn btn-neutral btn-sm" disabled={reload.isPending} onClick={() => reload.mutate(undefined, { onSuccess: () => notify({ type: 'success', title: 'nginx перезавантажено' }) })}>
					<TbRefresh className="size-4" />
					Перезавантажити
				</button>
			</div>
		</div>
	);
}

function SiteEditor({ site, onTest }: { site: NginxSiteContent; onTest: (result: NginxTest) => void }) {
	const [content, setContent] = useState(site.content);
	const [isEnabled, setIsEnabled] = useState(site.isEnabled);
	const save = useSaveSite();
	const remove = useRemoveSite();
	const confirm = useConfirm();
	const notify = useNotify();
	const [, setFile] = useSearchParam<string>('file', '');
	const isDirty = content !== site.content || isEnabled !== site.isEnabled;

	// mutateAsync: after saving, the editor remounts with the new content and mutate's own callbacks would be lost.
	function handleSave() {
		save.mutateAsync({ file: site.file, body: { content, isEnabled } }).then(() => {
			onTest({ ok: true, output: 'nginx -t: синтаксис коректний, nginx перезавантажено' });
			notify({ type: 'success', title: `${site.file} збережено`, message: 'nginx перезавантажено' });
		}, (error: unknown) => {
			const output = error instanceof ApiError ? error.details?.content : undefined;
			onTest({ ok: false, output: output ?? (error instanceof Error ? error.message : 'Не вдалося зберегти') });
		});
	}

	async function handleRemove() {
		if (await confirm({ title: `Видалити ${site.file}?`, message: 'Файл зникне з sites-available і sites-enabled, nginx перезавантажиться.', typeToConfirm: site.file })) {
			remove.mutateAsync(site.file).then(() => {
				setFile('');
				notify({ type: 'success', title: `${site.file} видалено` });
			}, () => undefined);
		}
	}

	return (
		<div className="flex flex-col flex-1 min-w-0 min-h-0">
			<div className="flex items-center gap-3 px-4 h-10 border-b border-base-content/10">
				<span className="font-mono text-sm truncate">{site.file}</span>
				{isDirty && <span className="badge badge-soft badge-warning badge-sm">Не збережено</span>}
				<label className="label gap-2 ml-auto text-sm cursor-pointer">
					<input type="checkbox" className="toggle toggle-xs toggle-success" checked={isEnabled} onChange={(event) => setIsEnabled(event.target.checked)} />
					Увімкнено
				</label>
				<button className="btn btn-ghost btn-sm btn-square" aria-label={`Видалити ${site.file}`} title="Видалити" disabled={remove.isPending} onClick={() => void handleRemove()}>
					<TbTrash className="size-4" />
				</button>
				<button className="btn btn-primary btn-sm" disabled={!isDirty || save.isPending} onClick={handleSave}>
					{save.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbDeviceFloppy className="size-4" />}
					Зберегти й застосувати
				</button>
			</div>
			<CodeArea value={content} onChange={setContent} label={`Конфігурація ${site.file}`} />
		</div>
	);
}

function EditorPane({ file, onTest }: { file: string; onTest: (result: NginxTest) => void }) {
	const { data, isPending, isError, error, refetch } = useNginxSite(file);
	if (isError) {
		return <ErrorState message={error.message} onRetry={() => void refetch()} />;
	}
	if (isPending) {
		return <div className="skeleton m-4 flex-1" />;
	}
	// A new key per loaded version: after saving, the editor starts from what is on disk.
	return <SiteEditor key={`${data.file}:${data.content.length}:${String(data.isEnabled)}`} site={data} onTest={onTest} />;
}

export default function WebServersPage() {
	const { data: status, isPending, isError, error, refetch } = useNginx();
	const [file, setFile] = useSearchParam<string>('file', '');
	const [test, setTest] = useState<NginxTest | null>(null);

	if (isError) {
		return <div className="bg-base-200 border-base-300 rounded-box h-full border p-4"><ErrorState message={error.message} onRetry={() => void refetch()} /></div>;
	}
	if (isPending) {
		return <div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4"><div className="skeleton h-16" /><div className="skeleton flex-1" /></div>;
	}
	if (!status.isInstalled) {
		return (
			<div className="bg-base-200 border-base-300 rounded-box h-full border p-4">
				<EmptyState icon={TbServer2} title="nginx не встановлено" description="Встановіть його на сервері: apt install nginx. Після цього тут з'являться сайти й редактор конфігурацій." />
			</div>
		);
	}

	const selected = status.sites.some((site) => site.file === file) ? file : status.sites[0]?.file ?? '';

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4 min-h-0">
			<StatsBar status={status} onTest={setTest} />

			<div className="flex flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<nav className="flex flex-col w-64 shrink-0 border-r border-base-content/10" aria-label="Конфігурації сайтів">
					<div className="flex items-center justify-between px-4 h-10 border-b border-base-content/10">
						<span className="text-sm font-semibold">Сайти</span>
						<Link to="/web-servers/new" className="btn btn-ghost btn-xs btn-square" aria-label="Новий сайт" title="Новий сайт">
							<TbPlus className="size-4" />
						</Link>
					</div>
					<ul className="menu w-full flex-1 min-h-0 overflow-auto flex-nowrap p-2 gap-1">
						{status.sites.map((site) => (
							<li key={site.file}>
								<button className={site.file === selected ? 'menu-active' : ''} title={site.domains.join(' ')} onClick={() => setFile(site.file)}>
									<TbFileCode className="size-4" />
									<span className={`flex-1 truncate font-mono text-xs text-left ${site.isEnabled ? '' : 'text-base-content/40'}`}>{site.file}</span>
									{site.isManaged && <span className="badge badge-ghost badge-xs" title="Створено панеллю (домен або проект)">панель</span>}
									{!site.isEnabled && <span className="badge badge-ghost badge-xs">вимк.</span>}
								</button>
							</li>
						))}
					</ul>
					<p className="px-4 py-2 text-xs text-base-content/40 font-mono border-t border-base-content/10">{status.directory}</p>
				</nav>

				<div className="flex flex-col flex-1 min-w-0">
					{selected === ''
						? <EmptyState icon={TbFileCode} title="Сайтів ще немає" action={<Link to="/web-servers/new" className="btn btn-primary btn-sm">Новий сайт</Link>} />
						: <EditorPane key={selected} file={selected} onTest={setTest} />}

					<footer className="flex items-center gap-2 px-4 min-h-8 border-t border-base-content/10 text-xs">
						{test && <span aria-hidden="true" className={`status ${test.ok ? 'status-success' : 'status-error'}`} />}
						{test && <span className={`py-1 whitespace-pre-wrap ${test.ok ? 'text-success' : 'text-error'}`}>{test.output}</span>}
						{!test && <span className="text-base-content/50">Збереження перевіряє всю конфігурацію (nginx -t) і застосовує її лише якщо перевірка пройшла</span>}
					</footer>
				</div>
			</div>
		</div>
	);
}
