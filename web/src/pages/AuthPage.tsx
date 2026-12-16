import { TbDoor, TbLock, TbUser } from 'react-icons/tb';

export default function AuthPage() {
	return (
		<div className="flex justify-center items-center w-screen h-screen bg-base-300">
			<div>
				<fieldset className="fieldset bg-base-200 border-base-300 rounded-box w-xs border p-4">
					<legend className="fieldset-legend text-lg font-bold bg-primary text-accent-content py-1 px-4 rounded">Вхід</legend>

					<label className="label mt-1"><TbUser />Логін</label>
					<input type="text" className="input" placeholder="Користувач сервера" autoComplete="username" />

					<label className="label mt-1"><TbLock />Пароль</label>
					<input type="password" className="input" placeholder="Пароль від облікового запису" autoComplete="current-password" />

					<button className="btn btn-neutral mt-4"><TbDoor />Увійти</button>

					<p className="mt-2 text-xs text-base-content/50">Використовуйте обліковий запис Linux, якому дозволено доступ до панелі.</p>
				</fieldset>
			</div>
		</div>
	);
}
