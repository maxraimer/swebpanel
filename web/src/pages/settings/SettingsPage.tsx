import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { FieldErrors } from 'react-hook-form';
import { TbBell, TbDeviceFloppy, TbRefresh, TbServer, TbShieldLock } from 'react-icons/tb';
import { Link } from 'react-router';
import { settingsSchema } from 'swebpanel-shared';
import type { NotificationEvent, Settings, SettingsInfo } from 'swebpanel-shared';
import { useSaveSettings, useSettings, useTestNotification } from '../../api/settings';
import { applyServerErrors } from '../../components/form/serverErrors';
import { useNotify } from '../../components/notifications/context';
import type { NotificationInput } from '../../components/notifications/context';
import ErrorState from '../../components/states/ErrorState';
import { formatDate } from '../../utils/format';

const testNotifications: NotificationInput[] = [
	{ type: 'success', title: 'Сервіс nginx перезапущено', message: 'Конфігурація застосована без помилок' },
	{ type: 'info', title: 'Розпочато резервне копіювання', message: 'Інкрементна копія → S3' },
	{ type: 'warning', title: 'Диск заповнений на 77%', message: '/dev/sda1 · вільно 19 ГБ' },
	{ type: 'error', title: 'Сервіс example-api впав', message: 'Main process exited, code=exited, status=1/FAILURE' },
	{ type: 'success', title: 'SSL для staging.example.com оновлено', message: 'Дійсний до 16.03.2027' },
];

const sections = [
	{ id: 'general', title: 'Загальні', icon: TbServer },
	{ id: 'security', title: 'Безпека панелі', icon: TbShieldLock },
	{ id: 'notifications', title: 'Сповіщення', icon: TbBell },
	{ id: 'updates', title: 'Оновлення', icon: TbRefresh },
];

const events: { id: NotificationEvent; title: string }[] = [
	{ id: 'service-failed', title: 'Сервіс впав' },
	{ id: 'ssl-expiring', title: 'SSL закінчується (за 14 днів)' },
	{ id: 'disk-full', title: 'Диск заповнений понад 90%' },
	{ id: 'new-ip-login', title: 'Вхід у панель з нового IP' },
	{ id: 'backup-failed', title: 'Резервна копія не вдалася' },
];

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
	return (
		<div className="grid grid-cols-1 md:grid-cols-[16rem_1fr] gap-2 md:gap-8 py-4 border-b border-base-content/10 last:border-b-0">
			<div>
				<div className="text-sm">{label}</div>
				{hint && <div className="text-xs text-base-content/50 mt-0.5">{hint}</div>}
			</div>
			<div className="flex flex-col justify-center gap-1">
				{children}
				{error && <span className="text-xs text-error" role="alert">{error}</span>}
			</div>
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

// The first message of a list field: "allowedIps" can fail as a whole or line by line.
function listError(errors: FieldErrors<Settings>): string | undefined {
	const field = errors.allowedIps;
	if (!field) {
		return undefined;
	}
	if (field.message) {
		return field.message;
	}
	const items = Array.isArray(field) ? field as ({ message?: string } | undefined)[] : [];
	const index = items.findIndex((item) => item?.message);
	return index === -1 ? undefined : `Рядок ${index + 1}: ${items[index]?.message}`;
}

// One address per line. The text is kept as typed (empty lines too); the form gets the non-empty lines.
function IpListInput({ value, hasError, onChange, onBlur }: { value: string[]; hasError: boolean; onChange: (value: string[]) => void; onBlur: () => void }) {
	const [text, setText] = useState(value.join('\n'));
	const [lastValue, setLastValue] = useState(value);

	// "Скасувати" resets the form: show its list again.
	if (value !== lastValue) {
		setLastValue(value);
		if (value.join('\n') !== text.split('\n').map((line) => line.trim()).filter(Boolean).join('\n')) {
			setText(value.join('\n'));
		}
	}

	function handleChange(event: React.ChangeEvent<HTMLTextAreaElement>) {
		setText(event.target.value);
		onChange(event.target.value.split('\n').map((line) => line.trim()).filter(Boolean));
	}

	return <textarea className={`textarea textarea-sm w-full max-w-sm bg-base-200 font-mono ${hasError ? 'textarea-error' : ''}`} rows={3} value={text} aria-label="Дозволені IP-адреси" onBlur={onBlur} onChange={handleChange} />;
}

function SettingsForm({ info }: { info: SettingsInfo }) {
	const form = useForm<Settings>({ resolver: zodResolver(settingsSchema), defaultValues: info.settings, mode: 'onTouched' });
	const { register, control, reset, setValue, getValues, formState: { errors, isDirty, isSubmitting } } = form;
	const telegramEnabled = useWatch({ control, name: 'telegramEnabled' });
	const ipAllowlistEnabled = useWatch({ control, name: 'ipAllowlistEnabled' });
	const allowedIps = useWatch({ control, name: 'allowedIps' });
	const save = useSaveSettings();
	const test = useTestNotification();
	const notify = useNotify();
	const [formError, setFormError] = useState<string | null>(null);
	const [activeSection, setActiveSection] = useState('general');

	// Closing the tab with unsaved changes asks first.
	useEffect(() => {
		if (!isDirty) {
			return;
		}
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	}, [isDirty]);

	function addOwnIp() {
		setValue('allowedIps', [...getValues('allowedIps'), info.clientIp], { shouldDirty: true, shouldValidate: true });
	}

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			await save.mutateAsync(data);
			reset(data);
			notify({ type: 'success', title: 'Налаштування збережено' });
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	function sendTest() {
		void form.handleSubmit((data) => {
			test.mutate(data, { onSuccess: ({ channels }) => notify({ type: 'success', title: 'Тестове сповіщення надіслано', message: channels.join(', ') }) });
		})();
	}

	function sendTestNotifications() {
		testNotifications.forEach((notification, index) => setTimeout(() => notify(notification), index * 400));
	}

	const timezones = info.timezones.includes(info.settings.timezone) ? info.timezones : [info.settings.timezone, ...info.timezones];

	return (
		<form className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex gap-4 min-h-0" noValidate onSubmit={(event) => void onSubmit(event)}>
			<nav className="hidden lg:block w-56 shrink-0" aria-label="Розділи налаштувань">
				<ul className="menu w-full p-0 gap-1">
					{sections.map((section) => (
						<li key={section.id}>
							<a href={`#${section.id}`} className={section.id === activeSection ? 'menu-active' : ''} onClick={() => setActiveSection(section.id)}>
								<section.icon className="size-4" />
								{section.title}
							</a>
						</li>
					))}
				</ul>
			</nav>

			<div className="flex flex-col flex-1 min-w-0 min-h-0">
				<fieldset className="flex-1 min-h-0 overflow-auto flex flex-col gap-4 pr-1" disabled={isSubmitting}>
					<Section id="general" title="Загальні">
						<Field label="Назва сервера" hint="Показується в заголовку вкладки браузера і в сповіщеннях" error={errors.serverName?.message}>
							<input type="text" className={`input input-sm w-full max-w-sm bg-base-200 ${errors.serverName ? 'input-error' : ''}`} {...register('serverName')} />
						</Field>
						<Field label="Часовий пояс" hint="Системний (timedatectl): за ним працюють cron, журнали й розклад копій" error={errors.timezone?.message}>
							<select className="select select-sm w-full max-w-sm bg-base-200" {...register('timezone')}>
								{timezones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
							</select>
						</Field>
					</Section>

					<Section id="security" title="Безпека панелі">
						<Field label="Вхід у панель" hint="Логін і пароль облікового запису Linux">
							<div className="flex flex-col gap-1 text-sm">
								<span>
									{'Дозволено: '}
									<span className="font-mono">{info.allowedLogins.join(', ')}</span>
								</span>
								<Link to="/users" className="text-xs text-primary hover:underline">Керувати доступом на сторінці «Користувачі»</Link>
							</div>
						</Field>
						<Field label="Двофакторна автентифікація (TOTP)" hint="Код із застосунку-автентифікатора потрібен при вході в панель і для підтвердження дій з правами root: керування користувачами, файрволом, сервісами, конфігами">
							<div className="flex flex-col gap-2 text-sm">
								<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
									<span className="badge badge-soft badge-success badge-sm">Обов'язкова</span>
									{info.totpConfiguredAt && <span className="text-xs text-base-content/50">{`застосунок підключено ${formatDate(info.totpConfiguredAt)}`}</span>}
								</div>
								<div className="flex flex-wrap gap-2">
									<Link to="/settings/totp" className="btn btn-neutral btn-xs">Підключити інший пристрій</Link>
									<Link to="/settings/recovery-codes" className={`btn btn-xs ${info.recoveryCodesLeft <= 2 ? 'btn-warning btn-soft' : 'btn-neutral'}`}>{`Резервні коди (${info.recoveryCodesLeft} з 10)`}</Link>
								</div>
							</div>
						</Field>
						<Field label="Не питати код повторно" hint="Скільки часу після підтвердження можна виконувати дії з правами root без нового коду">
							<select className="select select-sm w-full max-w-sm bg-base-200" {...register('elevationMinutes', { valueAsNumber: true })}>
								<option value="0">Питати щоразу</option>
								<option value="5">5 хвилин</option>
								<option value="15">15 хвилин</option>
								<option value="30">30 хвилин</option>
							</select>
						</Field>
						<Field label="Тривалість сесії" hint="Після цього часу без активності потрібно увійти знову">
							<select className="select select-sm w-full max-w-sm bg-base-200" {...register('sessionMinutes', { valueAsNumber: true })}>
								<option value="15">15 хвилин</option>
								<option value="60">1 година</option>
								<option value="480">8 годин</option>
							</select>
						</Field>
						<Field label="Білий список IP" hint="Панель відкривається лише з дозволених адрес; решта отримує 403. З самого сервера (127.0.0.1, SSH-тунель) можна завжди">
							<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Доступ лише з дозволених IP" {...register('ipAllowlistEnabled', { deps: ['allowedIps'] })} />
						</Field>
						<Field label="Дозволені IP-адреси" hint="По одній на рядок, можна мережу (10.0.0.0/24). Список зберігається, навіть коли режим вимкнено" error={listError(errors)}>
							<div className={`flex flex-col gap-2 ${ipAllowlistEnabled ? '' : 'opacity-50'}`}>
								<Controller control={control} name="allowedIps" render={({ field }) => <IpListInput value={field.value} hasError={errors.allowedIps !== undefined} onChange={field.onChange} onBlur={field.onBlur} />} />
								<div className="flex flex-wrap items-center gap-2 text-xs text-base-content/60">
									<span>
										{'Ваша адреса: '}
										<span className="font-mono text-base-content/80">{info.clientIp}</span>
									</span>
									{!allowedIps.includes(info.clientIp) && <button type="button" className="btn btn-neutral btn-xs" onClick={addOwnIp}>Додати мою адресу</button>}
								</div>
							</div>
						</Field>
						<Field label="Порт панелі" hint="Змінюється в /etc/swebpanel/swebpanel.env (PORT) з перезапуском сервісу">
							<span className="font-mono text-sm">{info.panelPort}</span>
						</Field>
					</Section>

					<Section id="notifications" title="Сповіщення">
						<Field label="Email для сповіщень" hint="Надсилається через sendmail: потрібен поштовий агент на сервері" error={errors.notifyEmail?.message}>
							<input type="email" className={`input input-sm w-full max-w-sm bg-base-200 ${errors.notifyEmail ? 'input-error' : ''}`} placeholder="admin@example.com" {...register('notifyEmail')} />
						</Field>
						<Field label="Telegram" hint="Надсилати сповіщення в чат через бота (@BotFather)">
							<input type="checkbox" className="toggle toggle-sm" aria-label="Сповіщення в Telegram" {...register('telegramEnabled')} />
							{telegramEnabled && (
								<div className="flex flex-col gap-2 mt-2 max-w-sm">
									<input type="text" className="input input-sm w-full bg-base-200 font-mono" placeholder="Токен бота 123456:ABC…" autoComplete="off" {...register('telegramBotToken')} />
									<input type="text" className="input input-sm w-full bg-base-200 font-mono" placeholder="ID чату" {...register('telegramChatId')} />
								</div>
							)}
						</Field>
						<Field label="Про що сповіщати">
							<div className="flex flex-col gap-2 text-sm">
								{events.map((event) => (
									<label key={event.id} className="flex items-center gap-2 cursor-pointer">
										<input type="checkbox" className="checkbox checkbox-xs" value={event.id} {...register('notifyEvents')} />
										{event.title}
									</label>
								))}
							</div>
						</Field>
						<Field label="Перевірка" hint="Надішле тестове повідомлення з тими даними, що зараз у формі (без збереження)">
							<div className="flex flex-wrap gap-2">
								<button type="button" className="btn btn-neutral btn-xs" disabled={test.isPending} onClick={sendTest}>
									{test.isPending && <span className="loading loading-spinner loading-xs" />}
									Надіслати тестове сповіщення
								</button>
								<button type="button" className="btn btn-ghost btn-xs" onClick={sendTestNotifications}>Показати сповіщення панелі</button>
							</div>
						</Field>
					</Section>

					<Section id="updates" title="Оновлення">
						<Field label="Версія панелі">
							<span className="font-mono text-sm">{`swebpanel ${info.panelVersion}`}</span>
						</Field>
						<Field label="Автоматичні оновлення безпеки" hint="unattended-upgrades для пакетів системи">
							<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Автоматичні оновлення безпеки" {...register('autoSecurityUpdates')} />
						</Field>
					</Section>
				</fieldset>

				<div className="flex items-center justify-end gap-2 pt-4">
					{formError && <span className="mr-auto text-xs text-error" role="alert">{formError}</span>}
					{!formError && isDirty && <span className="mr-auto text-xs text-warning">Є незбережені зміни</span>}
					<button type="button" className="btn btn-ghost btn-sm" disabled={!isDirty || isSubmitting} onClick={() => reset()}>Скасувати</button>
					<button type="submit" className="btn btn-primary btn-sm" disabled={!isDirty || isSubmitting}>
						{isSubmitting ? <span className="loading loading-spinner loading-xs" /> : <TbDeviceFloppy className="size-4" />}
						Зберегти
					</button>
				</div>
			</div>
		</form>
	);
}

export default function SettingsPage() {
	const { data, isPending, isError, error, refetch } = useSettings();

	if (isError) {
		return (
			<div className="bg-base-200 border-base-300 rounded-box h-full border p-4">
				<ErrorState message={error.message} onRetry={() => void refetch()} />
			</div>
		);
	}
	if (isPending) {
		return (
			<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col gap-4">
				{[1, 2, 3].map((item) => <div key={item} className="skeleton h-48 w-full" />)}
			</div>
		);
	}
	return <SettingsForm info={data} />;
}
