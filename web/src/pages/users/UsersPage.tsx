import type { IconType } from 'react-icons';
import { TbBrandMinecraft, TbCrown, TbDeviceGamepad2, TbInfoCircle, TbKey, TbLock, TbLockOpen, TbRefresh, TbSearch, TbServerCog, TbTrash, TbUser, TbUserPlus, TbUsers } from 'react-icons/tb';
import { Link } from 'react-router';
import type { ServerUser, UserKind } from 'swebpanel-shared';
import { useCurrentUser } from '../../api/auth';
import { useDeleteUser, useUpdateUser, useUsers } from '../../api/users';
import ActionsMenu from '../../components/ActionsMenu';
import type { MenuEntry } from '../../components/ActionsMenu';
import { useConfirm } from '../../components/confirm/context';
import { useNotify } from '../../components/notifications/context';
import EmptyState from '../../components/states/EmptyState';
import ErrorState from '../../components/states/ErrorState';
import SkeletonRows from '../../components/states/SkeletonRows';
import { useSearchParam } from '../../hooks/useSearchParam';
import { formatDateTime } from '../../utils/format';

// Linux accounts on the server (NSS: /etc/passwd, LDAP…). Panel sign-in also uses them,
// but only for accounts explicitly allowed here (panelAccess).
const kindView: Record<UserKind, { label: string; badge: string; icon: IconType }> = {
	admin: { label: 'Адміністратор', badge: 'badge-primary', icon: TbCrown },
	regular: { label: 'Користувач', badge: 'badge-ghost text-base-content/70', icon: TbUser },
	service: { label: 'Сервіс', badge: 'badge-secondary', icon: TbServerCog },
	system: { label: 'Системний', badge: 'badge-ghost text-base-content/50', icon: TbServerCog },
};

const filterValues = ['all', 'people', 'service'] as const;
type Filter = typeof filterValues[number];

const kindFilters: { value: Filter; title: string }[] = [
	{ value: 'all', title: 'Усі' },
	{ value: 'people', title: 'Люди' },
	{ value: 'service', title: 'Сервісні' },
];

function matchesFilter(user: ServerUser, filter: Filter): boolean {
	if (filter === 'people') {
		return user.kind === 'admin' || user.kind === 'regular';
	}
	if (filter === 'service') {
		return user.kind === 'service' || user.kind === 'system';
	}
	return true;
}

function serviceIcon(user: ServerUser): IconType {
	const name = user.service?.name ?? '';
	if (name.includes('minecraft')) {
		return TbBrandMinecraft;
	}
	if (name.includes('cs2') || name.includes('game')) {
		return TbDeviceGamepad2;
	}
	return kindView[user.kind].icon;
}

function UserIcon({ icon: Icon, className }: { icon: IconType; className: string }) {
	return <Icon className={className} />;
}

function PanelAccessCell({ user }: { user: ServerUser }) {
	const update = useUpdateUser();
	const notify = useNotify();

	if (user.panelBlockReason) {
		return (
			<span className="inline-flex items-center gap-1 text-base-content/30" title={user.panelBlockReason}>
				<TbLock className="size-3.5" />
				<span className="sr-only">{user.panelBlockReason}</span>
			</span>
		);
	}

	function change(panelAccess: boolean) {
		const title = panelAccess ? `Користувачу ${user.login} дозволено вхід у панель` : `Користувачу ${user.login} заборонено вхід у панель`;
		update.mutate({ login: user.login, panelAccess }, { onSuccess: () => notify({ type: 'success', title }) });
	}

	return <input type="checkbox" className="toggle toggle-xs toggle-success" checked={user.panelAccess} disabled={update.isPending} aria-label={`Доступ до панелі для ${user.login}`} onChange={(event) => change(event.target.checked)} />;
}

function UserActions({ user, isSelf }: { user: ServerUser; isSelf: boolean }) {
	const update = useUpdateUser();
	const remove = useDeleteUser();
	const confirm = useConfirm();
	const notify = useNotify();
	const isManageable = user.kind !== 'system' && user.uid !== 0;

	async function removeUser(removeHome: boolean) {
		const message = removeHome
			? `Обліковий запис ${user.login} і тека ${user.home} будуть видалені назавжди.`
			: `Обліковий запис ${user.login} буде видалено, тека ${user.home} залишиться.`;
		if (await confirm({ title: 'Видалити користувача?', message, typeToConfirm: user.login })) {
			// mutateAsync: the row is gone from the list before mutate()'s own callbacks could run.
			remove.mutateAsync({ login: user.login, removeHome }).then(() => notify({ type: 'success', title: `Користувача ${user.login} видалено` }), () => undefined);
		}
	}

	function setLocked(isLocked: boolean) {
		const title = isLocked ? `Користувача ${user.login} заблоковано` : `Користувача ${user.login} розблоковано`;
		update.mutate({ login: user.login, isLocked }, { onSuccess: () => notify({ type: 'success', title }) });
	}

	const items: MenuEntry[] = [
		{ icon: TbKey, label: 'SSH-ключі', to: `/ssh-keys?user=${encodeURIComponent(user.login)}` },
	];
	if (isManageable) {
		items.push(
			user.isLocked
				? { icon: TbLockOpen, label: 'Розблокувати', onSelect: () => setLocked(false) }
				: { icon: TbLock, label: 'Заблокувати', onSelect: () => setLocked(true), isDisabled: isSelf },
			null,
			{ icon: TbTrash, label: 'Видалити', onSelect: () => void removeUser(false), isDanger: true, isDisabled: isSelf },
			{ icon: TbTrash, label: 'Видалити з текою', onSelect: () => void removeUser(true), isDanger: true, isDisabled: isSelf },
		);
	}

	return <ActionsMenu label={`Дії для ${user.login}`} items={items} />;
}

function UserRow({ user, isSelf }: { user: ServerUser; isSelf: boolean }) {
	const kind = kindView[user.kind];
	const canLogin = !/(nologin|false)$/.test(user.shell);

	return (
		<tr className={`group hover:bg-base-content/5 ${user.isLocked ? 'opacity-50' : ''}`}>
			<td>
				<div className="flex items-center gap-3">
					<div className={`grid place-items-center size-8 shrink-0 rounded-field ${user.kind === 'service' ? 'bg-secondary/15 text-secondary' : 'bg-base-content/10 text-base-content/70'}`}>
						<UserIcon icon={serviceIcon(user)} className="size-4" />
					</div>
					<div className="min-w-0">
						<div className="flex items-center gap-2">
							<span className="font-mono">{user.login}</span>
							{user.isLocked && <TbLock className="size-3.5 text-error" title="Обліковий запис заблоковано" />}
							{isSelf && <span className="badge badge-xs badge-ghost">ви</span>}
						</div>
						<div className="text-xs text-base-content/40 tabular-nums">
							{'UID '}
							{user.uid}
							{user.name && user.name !== user.login ? ` · ${user.name}` : ''}
						</div>
					</div>
				</div>
			</td>
			<td>
				<span className={`badge badge-soft badge-sm ${kind.badge}`}>{kind.label}</span>
			</td>
			<td>
				<PanelAccessCell user={user} />
			</td>
			<td>
				{user.service
					? (
							<Link to={`/services?q=${encodeURIComponent(user.service.name)}`} className="flex items-center gap-2 text-sm hover:text-primary">
								<span aria-hidden="true" className={`status ${user.service.isRunning ? 'status-success' : 'bg-base-content/30'}`} />
								<span className="font-mono">{user.service.name}</span>
							</Link>
						)
					: <span className="text-base-content/30">—</span>}
			</td>
			<td className="hidden 2xl:table-cell">
				<div className="flex flex-wrap gap-1">
					{user.groups.map((group) => (
						<span key={group} className={`badge badge-sm font-mono ${group === 'sudo' || group === 'root' ? 'badge-warning badge-soft' : 'badge-ghost text-base-content/60'}`}>{group}</span>
					))}
				</div>
			</td>
			<td className="hidden xl:table-cell font-mono text-xs text-base-content/60">{user.home}</td>
			<td className={`hidden 2xl:table-cell font-mono text-xs ${canLogin ? 'text-base-content/70' : 'text-base-content/40'}`}>{user.shell}</td>
			<td className="text-right">
				{user.sshKeys > 0
					? (
							<Link to={`/ssh-keys?user=${encodeURIComponent(user.login)}`} className="inline-flex items-center gap-1 tabular-nums text-base-content/70 hover:text-primary">
								<TbKey className="size-3.5" />
								{user.sshKeys}
							</Link>
						)
					: <span className="text-base-content/30">—</span>}
			</td>
			<td className="text-base-content/60 whitespace-nowrap">{user.lastLogin ? formatDateTime(user.lastLogin) : <span className="text-base-content/30">—</span>}</td>
			<td>
				<div className="flex justify-end">
					<UserActions user={user} isSelf={isSelf} />
				</div>
			</td>
		</tr>
	);
}

export default function UsersPage() {
	const { data: users = [], isPending, isFetching, isLoadingError, error, refetch } = useUsers();
	const { data: me } = useCurrentUser();
	const [filter, setFilter] = useSearchParam<Filter>('filter', 'all', filterValues);
	const [showSystem, setShowSystem] = useSearchParam<'0' | '1'>('system', '0', ['0', '1']);
	const [query, setQuery] = useSearchParam<string>('q', '');

	const needle = query.trim().toLowerCase();
	const visible = users.filter((user) => matchesFilter(user, filter)
		&& (showSystem === '1' || user.kind !== 'system' || user.service?.isRunning === true)
		&& (needle === '' || [user.login, user.name, ...user.groups, user.service?.name ?? ''].some((text) => text.toLowerCase().includes(needle))));
	const systemCount = users.filter((user) => user.kind === 'system').length;

	let content: React.ReactNode;
	if (isLoadingError) {
		content = <ErrorState message={error.message} onRetry={() => void refetch()} />;
	} else if (!isPending && visible.length === 0) {
		content = <EmptyState icon={TbUsers} title="Нікого не знайдено" description="Змініть фільтр або пошуковий запит." />;
	} else {
		content = (
			<table className="table table-sm table-pin-rows">
				<thead>
					<tr className="bg-base-300 text-base-content/50">
						<th>Користувач</th>
						<th>Тип</th>
						<th>Панель</th>
						<th>Сервіс</th>
						<th className="hidden 2xl:table-cell">Групи</th>
						<th className="hidden xl:table-cell">Домашня тека</th>
						<th className="hidden 2xl:table-cell">Оболонка</th>
						<th className="text-right">SSH</th>
						<th>Останній вхід</th>
						<th className="w-12" />
					</tr>
				</thead>
				<tbody>
					{isPending && <SkeletonRows columns={10} cellClassNames={[undefined, undefined, undefined, undefined, 'hidden 2xl:table-cell', 'hidden xl:table-cell', 'hidden 2xl:table-cell']} />}
					{visible.map((user) => <UserRow key={user.login} user={user} isSelf={user.login === me?.login} />)}
				</tbody>
			</table>
		);
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{kindFilters.map((item) => (
							<button key={item.value} className={`btn btn-sm join-item ${item.value === filter ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={item.value === filter} onClick={() => setFilter(item.value)}>
								{item.title}
							</button>
						))}
					</div>

					<label className="label gap-2 ml-2 text-sm text-base-content/70 cursor-pointer">
						<input type="checkbox" className="toggle toggle-xs" checked={showSystem === '1'} onChange={(event) => setShowSystem(event.target.checked ? '1' : '0')} />
						Показувати системних
					</label>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Логін, група або сервіс" value={query} onChange={(event) => setQuery(event.target.value)} />
					</label>

					<button className="btn btn-neutral btn-sm btn-square" aria-label="Оновити" title="Оновити" disabled={isFetching} onClick={() => void refetch()}>
						<TbRefresh className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
					</button>

					<Link to="/users/new" className="btn btn-primary btn-sm">
						<TbUserPlus className="size-4" />
						Створити користувача
					</Link>
				</div>

				<div className="flex items-center gap-2 px-4 py-2 border-b border-base-content/10 text-xs text-base-content/60">
					<TbInfoCircle className="size-4 shrink-0 text-info" />
					Увійти в панель можуть лише користувачі з увімкненою колонкою «Панель». root, системні й сервісні облікові записи заборонені завжди. Зміна доступу потребує підтвердження.
				</div>

				<div className="flex-1 min-h-0 overflow-auto">{content}</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{users.length - systemCount}
						{' користувачів, '}
						{systemCount}
						{' системних'}
					</span>
					<span>
						{users.filter((user) => user.panelAccess).length}
						{' з доступом до панелі'}
					</span>
					<span className="ml-auto">
						{'Облікові записи Linux з '}
						<span className="font-mono">/etc/passwd</span>
					</span>
				</footer>
			</div>
		</div>
	);
}
