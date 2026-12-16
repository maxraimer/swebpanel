import { useState } from 'react';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
type Kind = 'person' | 'service';

const groups = [
	{ name: 'docker', hint: 'керування контейнерами, фактично рівнозначно root' },
	{ name: 'www-data', hint: 'доступ до файлів сайтів' },
	{ name: 'adm', hint: 'читання системних журналів' },
	{ name: 'sudo', hint: 'повні права адміністратора' },
];

export default function NewUserPage() {
	const [kind, setKind] = useState<Kind>('person');
	const [login, setLogin] = useState('olena');
	const isPerson = kind === 'person';
	const home = isPerson ? `/home/${login}` : `/srv/${login}`;
	const shell = isPerson ? '/bin/bash' : '/usr/sbin/nologin';

	const aside = (
		<>
			<PreviewCard title="Команди" code={`useradd --create-home \\\n  --home-dir ${home} \\\n  --shell ${shell} \\\n  ${login}${isPerson ? `\nusermod -aG www-data ${login}` : ''}`} />
			{isPerson && <p className="text-xs text-base-content/50">Пароль для входу по SSH не встановлюється: лише ключі. Пароль потрібен тільки для входу в панель, якщо його дозволено.</p>}
		</>
	);

	return (
		<FormPage backTo="/users" backLabel="Користувачі" title="Новий користувач" submitLabel="Створити користувача" confirmAction={`Створити користувача Linux ${login}`} aside={aside}>
			<FormSection title="Тип">
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-4">
					<label className={`flex flex-col gap-1 p-4 rounded-box border cursor-pointer ${isPerson ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
						<span className="flex items-center justify-between text-sm font-semibold">
							Людина
							<input type="radio" name="kind" className="radio radio-xs radio-primary" checked={isPerson} onChange={() => setKind('person')} />
						</span>
						<span className="text-xs text-base-content/50">Вхід по SSH-ключу, домашня тека в /home</span>
					</label>
					<label className={`flex flex-col gap-1 p-4 rounded-box border cursor-pointer ${isPerson ? 'border-base-content/10 hover:border-base-content/25' : 'border-primary bg-primary/10'}`}>
						<span className="flex items-center justify-between text-sm font-semibold">
							Сервісний
							<input type="radio" name="kind" className="radio radio-xs radio-primary" checked={!isPerson} onChange={() => setKind('service')} />
						</span>
						<span className="text-xs text-base-content/50">Лише для запуску процесів, без входу. Зазвичай створюється разом з проектом</span>
					</label>
				</div>
			</FormSection>

			<FormSection title="Обліковий запис">
				<FormField label="Логін" hint="Малі латинські літери, цифри, дефіс">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" value={login} onChange={(event) => setLogin(event.target.value)} />
				</FormField>
				<FormField label="Домашня тека">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" value={home} readOnly />
				</FormField>
				<FormField label="Оболонка">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" value={shell} readOnly />
				</FormField>
			</FormSection>

			{isPerson && (
				<>
					<FormSection title="Групи">
						<div className="flex flex-col gap-2 py-4">
							{groups.map((group) => (
								<label key={group.name} className="flex items-center gap-3 text-sm cursor-pointer">
									<input type="checkbox" className={`checkbox checkbox-xs ${group.name === 'sudo' ? 'checkbox-warning' : ''}`} defaultChecked={group.name === 'www-data'} />
									<span className="font-mono w-20">{group.name}</span>
									<span className={`text-xs ${group.name === 'sudo' || group.name === 'docker' ? 'text-warning' : 'text-base-content/50'}`}>{group.hint}</span>
								</label>
							))}
						</div>
					</FormSection>

					<FormSection title="Доступ">
						<FormField label="SSH-ключ" hint="Публічний ключ. Можна додати пізніше на сторінці «SSH ключі»">
							<textarea className="textarea textarea-sm w-full bg-base-300 font-mono text-xs" rows={3} placeholder="ssh-ed25519 AAAA… olena@laptop" />
						</FormField>
						<FormField label="Вхід у панель" hint="Потрібен пароль Linux і код 2FA, який користувач налаштує при першому вході">
							<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Дозволити вхід у панель" />
						</FormField>
					</FormSection>
				</>
			)}
		</FormPage>
	);
}
