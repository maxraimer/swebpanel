import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { createUserRequestSchema } from 'swebpanel-shared';
import type { CreateUserRequest, UserGroup } from 'swebpanel-shared';
import { useCreateUser } from '../../api/users';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';
import { useNotify } from '../../components/notifications/context';

const groups: { name: UserGroup; hint: string }[] = [
	{ name: 'docker', hint: 'керування контейнерами, фактично рівнозначно root' },
	{ name: 'www-data', hint: 'доступ до файлів сайтів' },
	{ name: 'adm', hint: 'читання системних журналів' },
	{ name: 'sudo', hint: 'повні права адміністратора' },
];

const defaultValues: CreateUserRequest = { kind: 'person', login: '', groups: ['www-data'], sshKey: '', panelAccess: false };

export default function NewUserPage() {
	const form = useForm<CreateUserRequest>({ resolver: zodResolver(createUserRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, setValue, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as CreateUserRequest;
	const isPerson = values.kind === 'person';
	const login = values.login || 'login';
	const home = isPerson ? `/home/${login}` : `/srv/${login}`;
	const shell = isPerson ? '/bin/bash' : '/usr/sbin/nologin';

	const preview = usePreview('/users/preview', values, createUserRequestSchema.safeParse(values).success);
	const create = useCreateUser();
	const navigate = useNavigate();
	const notify = useNotify();
	const [formError, setFormError] = useState<string | null>(null);

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			await create.mutateAsync(data);
			notify({ type: 'success', title: `Користувача ${data.login} створено` });
			void navigate('/users');
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const aside = (
		<>
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
			{isPerson && <p className="text-xs text-base-content/50">Пароль для входу по SSH не встановлюється: лише ключі. Пароль потрібен тільки для входу в панель, якщо його дозволено (задається командою passwd).</p>}
		</>
	);

	return (
		<FormPage backTo="/users" backLabel="Користувачі" title="Новий користувач" submitLabel="Створити користувача" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Тип">
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-4">
					<label className={`flex flex-col gap-1 p-4 rounded-box border cursor-pointer ${isPerson ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
						<span className="flex items-center justify-between text-sm font-semibold">
							Людина
							<input type="radio" value="person" className="radio radio-xs radio-primary" {...register('kind')} />
						</span>
						<span className="text-xs text-base-content/50">Вхід по SSH-ключу, домашня тека в /home</span>
					</label>
					<label className={`flex flex-col gap-1 p-4 rounded-box border cursor-pointer ${isPerson ? 'border-base-content/10 hover:border-base-content/25' : 'border-primary bg-primary/10'}`}>
						<span className="flex items-center justify-between text-sm font-semibold">
							Сервісний
							<input type="radio" value="service" className="radio radio-xs radio-primary" {...register('kind', { onChange: () => setValue('panelAccess', false) })} />
						</span>
						<span className="text-xs text-base-content/50">Лише для запуску процесів, без входу. Зазвичай створюється разом з проектом</span>
					</label>
				</div>
			</FormSection>

			<FormSection title="Обліковий запис">
				<FormField label="Логін" hint="Малі латинські літери, цифри, дефіс" error={errors.login?.message}>
					<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.login ? 'input-error' : ''}`} placeholder="olena" autoComplete="off" spellCheck={false} {...register('login')} />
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
									<input type="checkbox" value={group.name} className={`checkbox checkbox-xs ${group.name === 'sudo' ? 'checkbox-warning' : ''}`} {...register('groups')} />
									<span className="font-mono w-20">{group.name}</span>
									<span className={`text-xs ${group.name === 'sudo' || group.name === 'docker' ? 'text-warning' : 'text-base-content/50'}`}>{group.hint}</span>
								</label>
							))}
						</div>
					</FormSection>

					<FormSection title="Доступ">
						<FormField label="SSH-ключ" hint="Публічний ключ. Можна додати пізніше на сторінці «SSH ключі»" error={errors.sshKey?.message}>
							<textarea className={`textarea textarea-sm w-full bg-base-300 font-mono text-xs ${errors.sshKey ? 'textarea-error' : ''}`} rows={3} placeholder="ssh-ed25519 AAAA… olena@laptop" spellCheck={false} {...register('sshKey')} />
						</FormField>
						<FormField label="Вхід у панель" hint="Потрібен пароль Linux і код 2FA, який користувач налаштує при першому вході">
							<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Дозволити вхід у панель" {...register('panelAccess')} />
						</FormField>
					</FormSection>
				</>
			)}
		</FormPage>
	);
}
