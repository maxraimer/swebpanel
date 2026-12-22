import type { IconType } from 'react-icons';
import { TbBrandMinecraft, TbCrown, TbDeviceGamepad2, TbDots, TbInfoCircle, TbKey, TbLock, TbSearch, TbServerCog, TbUser, TbUserPlus } from 'react-icons/tb';
import { Link } from 'react-router';
import { requestElevation } from '../../api/elevation';
import { useNotify } from '../../components/notifications/context';

// Static mock data: the page is design-only for now, there is no backend connection yet.
// These are Linux accounts on the server (/etc/passwd). Panel sign-in also uses them,
// but only for accounts explicitly allowed here (panelAccess).
type UserKind = 'admin' | 'regular' | 'service' | 'system';

interface ServerUser {
	login: string;
	uid: number;
	kind: UserKind;
	groups: string[];
	home: string;
	shell: string;
	sshKeys: number;
	diskUsage?: string;
	lastLogin?: string;
	isLocked: boolean;
	panelAccess: boolean;
	service?: { name: string; icon: IconType; isRunning: boolean };
}

const users: ServerUser[] = [
	{ login: 'root', uid: 0, kind: 'admin', groups: ['root'], home: '/root', shell: '/bin/bash', sshKeys: 4, diskUsage: '1.2 ГБ', lastLogin: 'сьогодні, 17:02', isLocked: false, panelAccess: false },
	{ login: 'maxim', uid: 1000, kind: 'admin', groups: ['sudo', 'docker', 'adm'], home: '/home/maxim', shell: '/bin/bash', sshKeys: 2, diskUsage: '3.4 ГБ', lastLogin: 'сьогодні, 11:24', isLocked: false, panelAccess: true },
	{ login: 'deploy', uid: 1001, kind: 'regular', groups: ['www-data', 'docker'], home: '/home/deploy', shell: '/bin/bash', sshKeys: 1, diskUsage: '640 МБ', lastLogin: 'сьогодні, 09:10', isLocked: false, panelAccess: false },
	{ login: 'cs2', uid: 1002, kind: 'service', groups: ['cs2'], home: '/srv/cs2', shell: '/usr/sbin/nologin', sshKeys: 0, diskUsage: '38.6 ГБ', isLocked: false, panelAccess: false, service: { name: 'cs2-server', icon: TbDeviceGamepad2, isRunning: true } },
	{ login: 'minecraft', uid: 1003, kind: 'service', groups: ['minecraft'], home: '/srv/minecraft', shell: '/usr/sbin/nologin', sshKeys: 0, diskUsage: '4.1 ГБ', isLocked: false, panelAccess: false, service: { name: 'minecraft', icon: TbBrandMinecraft, isRunning: false } },
	{ login: 'backup', uid: 1004, kind: 'regular', groups: ['backup'], home: '/home/backup', shell: '/bin/bash', sshKeys: 1, diskUsage: '120 МБ', lastLogin: '16.12.2026 03:00', isLocked: false, panelAccess: false },
	{ login: 'olddev', uid: 1005, kind: 'regular', groups: ['www-data'], home: '/home/olddev', shell: '/bin/bash', sshKeys: 1, diskUsage: '2.2 ГБ', lastLogin: '18.08.2026', isLocked: true, panelAccess: false },
	{ login: 'www-data', uid: 33, kind: 'system', groups: ['www-data'], home: '/var/www', shell: '/usr/sbin/nologin', sshKeys: 0, isLocked: false, panelAccess: false, service: { name: 'nginx', icon: TbServerCog, isRunning: true } },
	{ login: 'postgres', uid: 114, kind: 'system', groups: ['postgres', 'ssl-cert'], home: '/var/lib/postgresql', shell: '/bin/bash', sshKeys: 0, isLocked: false, panelAccess: false, service: { name: 'postgresql', icon: TbServerCog, isRunning: true } },
];

const kindView: Record<UserKind, { label: string; badge: string; icon: IconType }> = {
	admin: { label: 'Адміністратор', badge: 'badge-primary', icon: TbCrown },
	regular: { label: 'Користувач', badge: 'badge-ghost text-base-content/70', icon: TbUser },
	service: { label: 'Сервіс', badge: 'badge-secondary', icon: TbServerCog },
	system: { label: 'Системний', badge: 'badge-ghost text-base-content/50', icon: TbServerCog },
};

const kindFilters = [
	{ title: 'Усі', isActive: false },
	{ title: 'Люди', isActive: false },
	{ title: 'Сервісні', isActive: false },
];

// Accounts that can never sign in to the panel, whatever the settings say.
function panelBlockReason(user: ServerUser): string | null {
	if (user.uid === 0) {
		return 'Вхід під root заборонено завжди';
	}
	if (user.kind === 'system' || user.kind === 'service') {
		return 'Системні та сервісні облікові записи не можуть входити в панель';
	}
	if (user.shell.endsWith('nologin')) {
		return 'Користувач без оболонки (nologin)';
	}
	if (user.isLocked) {
		return 'Обліковий запис заблоковано';
	}
	return null;
}

function UserIcon({ icon: Icon, className }: { icon: IconType; className: string }) {
	return <Icon className={className} />;
}

function PanelAccessCell({ user, onRequestChange }: { user: ServerUser; onRequestChange: (user: ServerUser) => void }) {
	const blockReason = panelBlockReason(user);

	if (blockReason) {
		return (
			<span className="inline-flex items-center gap-1 text-base-content/30" title={blockReason}>
				<TbLock className="size-3.5" />
				<span className="sr-only">{blockReason}</span>
			</span>
		);
	}
	return <input type="checkbox" className="toggle toggle-xs toggle-success" checked={user.panelAccess} onChange={() => onRequestChange(user)} aria-label={`Доступ до панелі для ${user.login}`} />;
}

function UserRow({ user, onRequestPanelChange }: { user: ServerUser; onRequestPanelChange: (user: ServerUser) => void }) {
	const kind = kindView[user.kind];
	const canLogin = !user.shell.endsWith('nologin');

	return (
		<tr className={`group hover:bg-base-content/5 ${user.isLocked ? 'opacity-50' : ''}`}>
			<td>
				<div className="flex items-center gap-3">
					<div className={`grid place-items-center size-8 shrink-0 rounded-field ${user.kind === 'service' ? 'bg-secondary/15 text-secondary' : 'bg-base-content/10 text-base-content/70'}`}>
						<UserIcon icon={user.service?.icon ?? kind.icon} className="size-4" />
					</div>
					<div className="min-w-0">
						<div className="flex items-center gap-2">
							<span className="font-mono">{user.login}</span>
							{user.isLocked && <TbLock className="size-3.5 text-error" title="Обліковий запис заблоковано" />}
						</div>
						<div className="text-xs text-base-content/40 tabular-nums">
							{'UID '}
							{user.uid}
						</div>
					</div>
				</div>
			</td>
			<td>
				<span className={`badge badge-soft badge-sm ${kind.badge}`}>{kind.label}</span>
			</td>
			<td>
				<PanelAccessCell user={user} onRequestChange={onRequestPanelChange} />
			</td>
			<td>
				{user.service
					? (
							<span className="flex items-center gap-2 text-sm">
								<span aria-hidden="true" className={`status ${user.service.isRunning ? 'status-success' : 'bg-base-content/30'}`} />
								<span className="font-mono">{user.service.name}</span>
							</span>
						)
					: <span className="text-base-content/30">—</span>}
			</td>
			<td>
				<div className="flex flex-wrap gap-1">
					{user.groups.map((group) => (
						<span key={group} className={`badge badge-sm font-mono ${group === 'sudo' || group === 'root' ? 'badge-warning badge-soft' : 'badge-ghost text-base-content/60'}`}>{group}</span>
					))}
				</div>
			</td>
			<td className="font-mono text-xs text-base-content/60">{user.home}</td>
			<td className={`font-mono text-xs ${canLogin ? 'text-base-content/70' : 'text-base-content/40'}`}>{user.shell}</td>
			<td className="text-right">
				{user.sshKeys > 0
					? (
							<span className="inline-flex items-center gap-1 tabular-nums text-base-content/70">
								<TbKey className="size-3.5" />
								{user.sshKeys}
							</span>
						)
					: <span className="text-base-content/30">—</span>}
			</td>
			<td className="text-right tabular-nums text-base-content/70">{user.diskUsage ?? '—'}</td>
			<td className="text-base-content/60">{user.lastLogin ?? <span className="text-base-content/30">—</span>}</td>
			<td>
				<div className="flex justify-end">
					<button className="btn btn-ghost btn-xs btn-square" aria-label={`Дії для ${user.login}`} title="Інші дії">
						<TbDots className="size-4" />
					</button>
				</div>
			</td>
		</tr>
	);
}

export default function UsersPage() {
	const notify = useNotify();
	const regularUsers = users.filter((user) => user.kind !== 'system');
	const systemCount = users.length - regularUsers.length;

	// Design-only until the page sends data (roadmap, stage 4.1): asks for the TOTP code directly.
	// Then PATCH /api/users/:login gets 403 ELEVATION_REQUIRED and the API client opens the dialog.
	function requestPanelChange(user: ServerUser) {
		const action = user.panelAccess ? `Заборонити користувачу ${user.login} вхід у панель` : `Дозволити користувачу ${user.login} вхід у панель`;
		void requestElevation(action).then((isConfirmed) => {
			if (isConfirmed) {
				notify({ type: 'success', title: 'Виконано', message: action });
			}
		});
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div className="join">
						{kindFilters.map((filter, index) => (
							<button key={filter.title} className={`btn btn-sm join-item ${index === 0 ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={index === 0}>
								{filter.title}
							</button>
						))}
					</div>

					<label className="label gap-2 ml-2 text-sm text-base-content/70 cursor-pointer">
						<input type="checkbox" className="toggle toggle-xs" defaultChecked />
						Показувати системних
					</label>

					<label className="input input-sm w-56 ml-auto bg-base-300">
						<TbSearch className="size-4 opacity-50" />
						<input type="search" placeholder="Логін, група або сервіс" />
					</label>

					<Link to="/users/new" className="btn btn-primary btn-sm">
						<TbUserPlus className="size-4" />
						Створити користувача
					</Link>
				</div>

				<div className="flex items-center gap-2 px-4 py-2 border-b border-base-content/10 text-xs text-base-content/60">
					<TbInfoCircle className="size-4 shrink-0 text-info" />
					Увійти в панель можуть лише користувачі з увімкненою колонкою «Панель». root, системні й сервісні облікові записи заборонені завжди. Зміна доступу потребує підтвердження.
				</div>

				<div className="flex-1 min-h-0 overflow-auto">
					<table className="table table-sm table-pin-rows">
						<thead>
							<tr className="bg-base-300 text-base-content/50">
								<th>Користувач</th>
								<th>Тип</th>
								<th>Панель</th>
								<th>Сервіс</th>
								<th>Групи</th>
								<th>Домашня тека</th>
								<th>Оболонка</th>
								<th className="text-right">SSH</th>
								<th className="text-right">Диск</th>
								<th>Останній вхід</th>
								<th className="w-12" />
							</tr>
						</thead>
						<tbody>
							{users.map((user) => <UserRow key={user.login} user={user} onRequestPanelChange={requestPanelChange} />)}
						</tbody>
					</table>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{regularUsers.length}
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
