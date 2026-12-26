import { useState } from 'react';
import { TbAlertTriangle, TbCopy, TbKey, TbPlus, TbTrash } from 'react-icons/tb';
import { Link } from 'react-router';
import type { SshConfig, SshKey } from 'swebpanel-shared';
import { sshConfigSchema } from 'swebpanel-shared';
import { useCurrentUser } from '../../api/auth';
import { useRemoveSshKey, useSaveSshConfig, useSshConfig, useSshKeys } from '../../api/ssh';
import { useUsers } from '../../api/users';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonCards from '../../components/states/SkeletonCards';
import { useSearchParam } from '../../hooks/useSearchParam';
import { formatDateTime } from '../../utils/format';
import { copyText } from '../../utils/clipboard';

function keyLabel(sshKey: SshKey): string {
	return sshKey.bits ? `${sshKey.type} ${sshKey.bits}` : sshKey.type;
}

function KeyCard({ sshKey, user }: { sshKey: SshKey; user: string }) {
	const remove = useRemoveSshKey();
	const confirm = useConfirm();
	const notify = useNotify();
	const name = sshKey.comment || sshKey.fingerprint.slice(7, 19);

	async function handleRemove() {
		const message = `Ключ ${name} (${keyLabel(sshKey)}) буде видалено з ~/.ssh/authorized_keys користувача ${user}. Входити з ним по SSH більше не вийде.`;
		if (await confirm({ title: 'Видалити SSH-ключ?', message })) {
			// mutateAsync: the card is gone from the list before mutate()'s own callbacks could run.
			remove.mutateAsync({ user, fingerprint: sshKey.fingerprint }).then(() => notify({ type: 'success', title: `Ключ ${name} видалено` }), () => undefined);
		}
	}

	function copyFingerprint() {
		void copyText(sshKey.fingerprint).then(() => notify({ type: 'info', title: 'Відбиток скопійовано' }));
	}

	return (
		<li className="group flex items-center gap-4 px-4 py-3 rounded-box border border-base-content/10 hover:bg-base-content/5">
			<div className={`grid place-items-center size-10 shrink-0 rounded-field ${sshKey.isWeak ? 'bg-warning/15 text-warning' : 'bg-primary/15 text-primary'}`}>
				<TbKey className="size-5" />
			</div>

			<div className="flex-1 min-w-0">
				<div className="flex items-center gap-2">
					<span className="font-semibold truncate">{name}</span>
					<span className={`badge badge-soft badge-sm ${sshKey.isWeak ? 'badge-warning' : 'badge-ghost text-base-content/60'}`}>{keyLabel(sshKey)}</span>
					{sshKey.options.length > 0 && <span className="badge badge-soft badge-sm badge-info font-mono truncate max-w-64" title={sshKey.options.join(', ')}>{sshKey.options.join(', ')}</span>}
				</div>
				<div className="flex items-center gap-1 mt-0.5">
					<span className="font-mono text-xs text-base-content/50 truncate">{sshKey.fingerprint}</span>
					<button className="btn btn-ghost btn-xs btn-square shrink-0" aria-label={`Копіювати відбиток ${name}`} title="Копіювати відбиток" onClick={copyFingerprint}>
						<TbCopy className="size-3.5" />
					</button>
				</div>
			</div>

			<div className="hidden md:block w-40 shrink-0 text-xs text-base-content/60">
				<div className={sshKey.lastUsed ? '' : 'text-warning'}>{sshKey.lastUsed ? `Вхід ${formatDateTime(sshKey.lastUsed)}` : 'Не використовувався 90 днів'}</div>
			</div>

			<button className="btn btn-neutral btn-sm btn-square shrink-0" aria-label={`Видалити ключ ${name}`} title="Видалити" disabled={remove.isPending} onClick={() => void handleRemove()}>
				{remove.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbTrash className="size-4" />}
			</button>
		</li>
	);
}

function SshConfigForm({ initial, file }: { initial: SshConfig; file: string }) {
	const [config, setConfig] = useState(initial);
	const save = useSaveSshConfig();
	const notify = useNotify();
	const check = sshConfigSchema.safeParse(config);
	const isChanged = JSON.stringify(config) !== JSON.stringify(initial);

	function update<K extends keyof SshConfig>(key: K, value: SshConfig[K]) {
		setConfig({ ...config, [key]: value });
	}

	function submit() {
		save.mutate(config, { onSuccess: () => notify({ type: 'success', title: 'Налаштування SSH збережено', message: 'sshd перезапущено' }) });
	}

	return (
		<>
			<label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
				<span>
					Вхід за паролем
					<span className="block text-xs text-base-content/50">PasswordAuthentication</span>
					<span className="block text-xs text-warning mt-1">Тримайте вимкненим: пароль Linux — це і пароль від панелі, тож з ним можна було б зайти по SSH</span>
				</span>
				<input type="checkbox" className="toggle toggle-sm" checked={config.passwordAuthentication} onChange={(event) => update('passwordAuthentication', event.target.checked)} />
			</label>

			<label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
				<span>
					Вхід за ключем
					<span className="block text-xs text-base-content/50">PubkeyAuthentication</span>
				</span>
				<input type="checkbox" className="toggle toggle-sm toggle-success" checked={config.pubkeyAuthentication} onChange={(event) => update('pubkeyAuthentication', event.target.checked)} />
			</label>

			<label className="flex flex-col gap-1 text-sm">
				<span>
					Вхід для root
					<span className="block text-xs text-base-content/50">PermitRootLogin</span>
				</span>
				<select className="select select-sm w-full bg-base-300" value={config.permitRootLogin} onChange={(event) => update('permitRootLogin', event.target.value as SshConfig['permitRootLogin'])}>
					<option value="yes">Дозволено</option>
					<option value="prohibit-password">Лише за ключем</option>
					<option value="no">Заборонено</option>
				</select>
			</label>

			<label className="flex flex-col gap-1 text-sm">
				<span>
					Порт
					<span className="block text-xs text-base-content/50">Port. Відкрийте новий порт у файрволі до збереження</span>
				</span>
				<input type="number" className="input input-sm w-full bg-base-300 font-mono" min={1} max={65535} value={config.port} onChange={(event) => update('port', Number(event.target.value))} />
			</label>

			{!check.success && <p className="text-xs text-error" role="alert">{check.error.issues[0]?.message}</p>}

			<div className="mt-auto flex flex-col gap-1">
				<span className="text-xs text-base-content/40 font-mono break-all">{file}</span>
				<button className="btn btn-neutral btn-sm" disabled={!isChanged || !check.success || save.isPending} onClick={submit}>
					{save.isPending && <span className="loading loading-spinner loading-xs" />}
					Зберегти й перезапустити sshd
				</button>
			</div>
		</>
	);
}

export default function SshKeysPage() {
	const { data: me } = useCurrentUser();
	const { data: users = [] } = useUsers();
	const owners = users.filter((user) => user.kind === 'admin' || user.kind === 'regular').map((user) => user.login);
	const [selected, setSelected] = useSearchParam<string>('user', '');
	const user = selected || me?.login || null;
	const tabs = user !== null && !owners.includes(user) ? [...owners, user] : owners;

	const { data: keys = [], isPending, isLoadingError, error, refetch } = useSshKeys(user);
	const { data: sshConfig } = useSshConfig();
	const weak = keys.filter((key) => key.isWeak);

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState error={error} onRetry={() => void refetch()} />;
	} else if (isPending) {
		content = <SkeletonCards count={3} />;
	} else if (keys.length === 0) {
		const action = <Link to={`/ssh-keys/new?user=${encodeURIComponent(user ?? '')}`} className="btn btn-primary btn-sm"><TbPlus className="size-4" />Додати ключ</Link>;
		content = <EmptyState icon={TbKey} title="Ключів немає" description={`Користувач ${user ?? ''} не може входити по SSH за ключем.`} action={action} />;
	} else {
		content = (
			<ul className="flex flex-col gap-2">
				{keys.map((sshKey) => <KeyCard key={sshKey.fingerprint} sshKey={sshKey} user={user ?? ''} />)}
			</ul>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div role="tablist" className="join flex-wrap">
						{tabs.map((login) => (
							<button key={login} role="tab" aria-selected={login === user} className={`btn btn-sm join-item font-mono ${login === user ? 'btn-primary' : 'btn-neutral'}`} onClick={() => setSelected(login === me?.login ? '' : login)}>
								{login}
							</button>
						))}
					</div>

					<span className="text-xs text-base-content/50 ml-2 font-mono">~/.ssh/authorized_keys</span>

					<Link to={`/ssh-keys/new?user=${encodeURIComponent(user ?? '')}`} className="btn btn-primary btn-sm ml-auto">
						<TbPlus className="size-4" />
						Додати ключ
					</Link>
				</div>

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto p-4 flex flex-col gap-3">
						{weak.length > 0 && (
							<div role="alert" className="alert alert-warning alert-soft py-2 text-sm">
								<TbAlertTriangle className="size-5" />
								<span>
									{weak.length === 1 ? 'Ключ ' : 'Ключі '}
									<span className="font-mono">{weak.map((key) => key.comment || key.fingerprint.slice(7, 19)).join(', ')}</span>
									{weak.length === 1 ? ' використовує застарілий алгоритм. Рекомендуємо замінити його на ED25519.' : ' використовують застарілий алгоритм. Рекомендуємо замінити їх на ED25519.'}
								</span>
							</div>
						)}
						{content}
					</div>

					<aside className="hidden xl:flex flex-col gap-4 w-80 shrink-0 p-4 border-l border-base-content/10" aria-label="Налаштування SSH">
						<span className="text-sm font-semibold">Налаштування SSH-сервера</span>
						{sshConfig ? <SshConfigForm key={JSON.stringify(sshConfig.config)} initial={sshConfig.config} file={sshConfig.file} /> : <div className="skeleton h-64 w-full" />}
					</aside>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{keys.length}
						{' ключів для '}
						<span className="font-mono">{user}</span>
					</span>
					<span className="ml-auto">{sshConfig?.version}</span>
				</footer>
			</div>
		</div>
	);
}
