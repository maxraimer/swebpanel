import { TbBell, TbDeviceFloppy, TbRefresh, TbServer, TbShieldLock } from 'react-icons/tb';
import { Link } from 'react-router';
import { useNotify } from '../components/notifications/context';
import type { NotificationInput } from '../components/notifications/context';

const testNotifications: NotificationInput[] = [
	{ type: 'success', title: 'Сервіс nginx перезапущено', message: 'Конфігурація застосована без помилок' },
	{ type: 'info', title: 'Розпочато резервне копіювання', message: 'Інкрементна копія → S3' },
	{ type: 'warning', title: 'Диск заповнений на 77%', message: '/dev/sda1 · вільно 19 ГБ' },
	{ type: 'error', title: 'Сервіс example-api впав', message: 'Main process exited, code=exited, status=1/FAILURE' },
	{ type: 'success', title: 'SSL для staging.example.com оновлено', message: 'Дійсний до 16.03.2027' },
];

// Static mock data: the page is design-only for now, there is no backend connection yet.
const sections = [
	{ id: 'general', title: 'Загальні', icon: TbServer },
	{ id: 'security', title: 'Безпека панелі', icon: TbShieldLock },
	{ id: 'notifications', title: 'Сповіщення', icon: TbBell },
	{ id: 'updates', title: 'Оновлення', icon: TbRefresh },
];

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
	return (
		<div className="grid grid-cols-1 md:grid-cols-[16rem_1fr] gap-2 md:gap-8 py-4 border-b border-base-content/10 last:border-b-0">
			<div>
				<div className="text-sm">{label}</div>
				{hint && <div className="text-xs text-base-content/50 mt-0.5">{hint}</div>}
			</div>
			<div className="flex items-center">{children}</div>
		</div>
	);
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
	return (
		<section id={id} className="scroll-mt-4 rounded-box border border-base-content/10 bg-base-300">
			<h2 className="px-6 h-12 flex items-center text-sm font-semibold border-b border-base-content/10">{title}</h2>
			<div className="px-6">{children}</div>
		</section>
	);
}

export default function SettingsPage() {
	const notify = useNotify();

	function sendTestNotifications() {
		testNotifications.forEach((notification, index) => setTimeout(() => notify(notification), index * 400));
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex gap-4 min-h-0">
			<nav className="hidden lg:block w-56 shrink-0" aria-label="Розділи налаштувань">
				<ul className="menu w-full p-0 gap-1">
					{sections.map((section) => (
						<li key={section.id}>
							<a href={`#${section.id}`} className={section.id === 'general' ? 'menu-active' : ''}>
								<section.icon className="size-4" />
								{section.title}
							</a>
						</li>
					))}
				</ul>
			</nav>

			<div className="flex flex-col flex-1 min-w-0 min-h-0">
				<div className="flex-1 min-h-0 overflow-auto flex flex-col gap-4 pr-1">
					<Section id="general" title="Загальні">
						<Field label="Назва сервера" hint="Показується в заголовку вкладки браузера">
							<input type="text" className="input input-sm w-full max-w-sm bg-base-200" defaultValue="server-01" />
						</Field>
						<Field label="Часовий пояс">
							<select className="select select-sm w-full max-w-sm bg-base-200" defaultValue="Europe/Kyiv">
								<option value="UTC">UTC</option>
								<option value="Europe/Kyiv">Europe/Kyiv (UTC+2)</option>
								<option value="Europe/Warsaw">Europe/Warsaw (UTC+1)</option>
							</select>
						</Field>
						<Field label="Мова інтерфейсу">
							<select className="select select-sm w-full max-w-sm bg-base-200" defaultValue="uk">
								<option value="uk">Українська</option>
								<option value="en">English</option>
							</select>
						</Field>
					</Section>

					<Section id="security" title="Безпека панелі">
						<Field label="Вхід у панель" hint="Логін і пароль облікового запису Linux">
							<div className="flex flex-col gap-1 text-sm">
								<span>
									{'Дозволено: '}
									<span className="font-mono">maxim</span>
								</span>
								<Link to="/users" className="text-xs text-primary hover:underline">Керувати доступом на сторінці «Користувачі»</Link>
							</div>
						</Field>
						<Field label="Двофакторна автентифікація (TOTP)" hint="Код із застосунку-автентифікатора потрібен при вході в панель і для підтвердження дій з правами root: керування користувачами, файрволом, сервісами, конфігами">
							<div className="flex flex-col gap-2 text-sm">
								<div className="flex items-center gap-3">
									<span className="badge badge-soft badge-success badge-sm">Обов'язкова</span>
									<span className="text-xs text-base-content/50">застосунок підключено 03.12.2026</span>
								</div>
								<div className="flex gap-2">
									<button className="btn btn-neutral btn-xs">Підключити інший пристрій</button>
									<button className="btn btn-neutral btn-xs">Резервні коди (8 з 10)</button>
								</div>
							</div>
						</Field>
						<Field label="Не питати код повторно" hint="Скільки часу після підтвердження можна виконувати дії з правами root без нового коду">
							<select className="select select-sm w-full max-w-sm bg-base-200" defaultValue="15">
								<option value="0">Питати щоразу</option>
								<option value="5">5 хвилин</option>
								<option value="15">15 хвилин</option>
								<option value="30">30 хвилин</option>
							</select>
						</Field>
						<Field label="Тривалість сесії" hint="Після цього часу без активності потрібно увійти знову">
							<select className="select select-sm w-full max-w-sm bg-base-200" defaultValue="60">
								<option value="15">15 хвилин</option>
								<option value="60">1 година</option>
								<option value="480">8 годин</option>
							</select>
						</Field>
						<Field label="Дозволені IP-адреси" hint="По одній на рядок. Порожньо — дозволено звідусіль">
							<textarea className="textarea textarea-sm w-full max-w-sm bg-base-200 font-mono" rows={3} defaultValue={'10.0.0.0/24\n203.0.113.50'} />
						</Field>
						<Field label="Порт панелі">
							<input type="number" className="input input-sm w-32 bg-base-200 font-mono" defaultValue={3000} />
						</Field>
					</Section>

					<Section id="notifications" title="Сповіщення">
						<Field label="Email для сповіщень">
							<input type="email" className="input input-sm w-full max-w-sm bg-base-200" defaultValue="admin@example.com" />
						</Field>
						<Field label="Сповіщення в панелі" hint="Спливають у правому верхньому куті. Надішле 5 тестових, щоб побачити стопку">
							<button className="btn btn-neutral btn-xs self-start" onClick={sendTestNotifications}>Надіслати тестові сповіщення</button>
						</Field>
						<Field label="Telegram" hint="Надсилати сповіщення в чат через бота">
							<input type="checkbox" className="toggle toggle-sm" aria-label="Сповіщення в Telegram" />
						</Field>
						<Field label="Про що сповіщати">
							<div className="flex flex-col gap-2 text-sm">
								<label className="flex items-center gap-2 cursor-pointer">
									<input type="checkbox" className="checkbox checkbox-xs" defaultChecked />
									Сервіс впав
								</label>
								<label className="flex items-center gap-2 cursor-pointer">
									<input type="checkbox" className="checkbox checkbox-xs" defaultChecked />
									SSL закінчується
								</label>
								<label className="flex items-center gap-2 cursor-pointer">
									<input type="checkbox" className="checkbox checkbox-xs" defaultChecked />
									Диск заповнений понад 90%
								</label>
								<label className="flex items-center gap-2 cursor-pointer">
									<input type="checkbox" className="checkbox checkbox-xs" />
									Вхід у панель з нового IP
								</label>
							</div>
						</Field>
					</Section>

					<Section id="updates" title="Оновлення">
						<Field label="Версія панелі">
							<div className="flex items-center gap-3 text-sm">
								<span className="font-mono">swebpanel 0.1.0</span>
								<span className="badge badge-soft badge-success badge-sm">Актуальна</span>
								<button className="btn btn-neutral btn-xs">Перевірити оновлення</button>
							</div>
						</Field>
						<Field label="Автоматичні оновлення безпеки" hint="unattended-upgrades для пакетів системи">
							<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Автоматичні оновлення безпеки" />
						</Field>
					</Section>
				</div>

				<div className="flex items-center justify-end gap-2 pt-4">
					<span className="mr-auto text-xs text-base-content/50">Є незбережені зміни</span>
					<button className="btn btn-ghost btn-sm">Скасувати</button>
					<button className="btn btn-primary btn-sm">
						<TbDeviceFloppy className="size-4" />
						Зберегти
					</button>
				</div>
			</div>
		</div>
	);
}
