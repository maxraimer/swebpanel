import { TbAlertTriangle, TbCopy, TbKey, TbPlus, TbTrash } from 'react-icons/tb';
import { Link } from 'react-router';

// Static mock data: the page is design-only for now, there is no backend connection yet.
interface SshKey {
	name: string;
	type: string;
	fingerprint: string;
	added: string;
	lastUsed?: string;
}

const users = ['root', 'deploy', 'backup'];

const keys: SshKey[] = [
	{ name: 'maxim@workstation', type: 'ED25519', fingerprint: 'SHA256:q3Vb9xPzT1mKc8RlW0yHnE4sJdUf6aGt2oLiX7vNbMQ', added: '03.09.2026', lastUsed: 'сьогодні, 17:02' },
	{ name: 'maxim@laptop', type: 'ED25519', fingerprint: 'SHA256:Zk4Rp8LwQ2sTn6Vy1bHcX9eMf3Ug7Aj0oDiK5tPqWrE', added: '11.10.2026', lastUsed: '12.12.2026' },
	{ name: 'github-actions-deploy', type: 'ED25519', fingerprint: 'SHA256:Hn2Wc7Kq5Rv9Ty3Lm8Pb1Xs6Fd4Ug0Ja7Ei2Oz5NkQt', added: '20.10.2026', lastUsed: 'сьогодні, 09:10' },
	{ name: 'old-office-pc', type: 'RSA 2048', fingerprint: 'SHA256:Bv6Nm1Qx8Lp3Wr7Ty2Zk9Hc5Df0Gs4Ja8Ue1Oi6XbRw', added: '14.01.2025' },
];

function KeyCard({ sshKey }: { sshKey: SshKey }) {
	const isWeak = sshKey.type.startsWith('RSA');

	return (
		<li className="group flex items-center gap-4 px-4 py-3 rounded-box border border-base-content/10 hover:bg-base-content/5">
			<div className={`grid place-items-center size-10 shrink-0 rounded-field ${isWeak ? 'bg-warning/15 text-warning' : 'bg-primary/15 text-primary'}`}>
				<TbKey className="size-5" />
			</div>

			<div className="flex-1 min-w-0">
				<div className="flex items-center gap-2">
					<span className="font-semibold truncate">{sshKey.name}</span>
					<span className={`badge badge-soft badge-sm ${isWeak ? 'badge-warning' : 'badge-ghost text-base-content/60'}`}>{sshKey.type}</span>
				</div>
				<div className="flex items-center gap-1 mt-0.5">
					<span className="font-mono text-xs text-base-content/50 truncate">{sshKey.fingerprint}</span>
					<button className="btn btn-ghost btn-xs btn-square shrink-0" aria-label={`Копіювати відбиток ${sshKey.name}`} title="Копіювати відбиток">
						<TbCopy className="size-3.5" />
					</button>
				</div>
			</div>

			<div className="hidden md:block w-36 shrink-0 text-xs text-base-content/60">
				<div>
					{'Додано '}
					{sshKey.added}
				</div>
				<div className={sshKey.lastUsed ? '' : 'text-warning'}>{sshKey.lastUsed ? `Вхід ${sshKey.lastUsed}` : 'Не використовувався'}</div>
			</div>

			<button className="btn btn-neutral btn-sm btn-square shrink-0" aria-label={`Видалити ключ ${sshKey.name}`} title="Видалити">
				<TbTrash className="size-4" />
			</button>
		</li>
	);
}

export default function SshKeysPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 p-2 bg-base-200/60">
					<div role="tablist" className="join">
						{users.map((user) => (
							<button key={user} role="tab" aria-selected={user === 'root'} className={`btn btn-sm join-item font-mono ${user === 'root' ? 'btn-primary' : 'btn-neutral'}`}>
								{user}
							</button>
						))}
					</div>

					<span className="text-xs text-base-content/50 ml-2 font-mono">~/.ssh/authorized_keys</span>

					<Link to="/ssh-keys/new" className="btn btn-primary btn-sm ml-auto">
						<TbPlus className="size-4" />
						Додати ключ
					</Link>
				</div>

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto p-4 flex flex-col gap-3">
						<div role="alert" className="alert alert-warning alert-soft py-2 text-sm">
							<TbAlertTriangle className="size-5" />
							<span>
								Ключ
								{' '}
								<span className="font-mono">old-office-pc</span>
								{' '}
								використовує RSA 2048 і не використовувався понад рік. Рекомендуємо його видалити.
							</span>
						</div>

						<ul className="flex flex-col gap-2">
							{keys.map((sshKey) => <KeyCard key={sshKey.fingerprint} sshKey={sshKey} />)}
						</ul>
					</div>

					<aside className="hidden xl:flex flex-col gap-4 w-80 shrink-0 p-4 border-l border-base-content/10" aria-label="Налаштування SSH">
						<span className="text-sm font-semibold">Налаштування SSH-сервера</span>

						<label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
							<span>
								Вхід за паролем
								<span className="block text-xs text-base-content/50">PasswordAuthentication</span>
								<span className="block text-xs text-warning mt-1">Тримайте вимкненим: пароль Linux — це і пароль від панелі, тож з ним можна було б зайти по SSH</span>
							</span>
							<input type="checkbox" className="toggle toggle-sm" />
						</label>

						<label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
							<span>
								Вхід лише за ключем
								<span className="block text-xs text-base-content/50">PubkeyAuthentication</span>
							</span>
							<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked />
						</label>

						<label className="flex flex-col gap-1 text-sm">
							<span>
								Вхід для root
								<span className="block text-xs text-base-content/50">PermitRootLogin</span>
							</span>
							<select className="select select-sm w-full bg-base-300" defaultValue="prohibit-password">
								<option value="yes">Дозволено</option>
								<option value="prohibit-password">Лише за ключем</option>
								<option value="no">Заборонено</option>
							</select>
						</label>

						<label className="flex flex-col gap-1 text-sm">
							<span>
								Порт
								<span className="block text-xs text-base-content/50">Port</span>
							</span>
							<input type="number" className="input input-sm w-full bg-base-300 font-mono" defaultValue={22} />
						</label>

						<button className="btn btn-neutral btn-sm mt-auto">Зберегти й перезапустити sshd</button>
					</aside>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span>
						{keys.length}
						{' ключі для '}
						<span className="font-mono">root</span>
					</span>
					<span className="ml-auto">OpenSSH 9.6p1</span>
				</footer>
			</div>
		</div>
	);
}
