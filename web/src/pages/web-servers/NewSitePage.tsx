import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { createSiteRequestSchema } from 'swebpanel-shared';
import type { CreateSiteRequest } from 'swebpanel-shared';
import { useCreateSite } from '../../api/nginx';
import { useProjects } from '../../api/projects';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';
import { useNotify } from '../../components/notifications/context';

const siteTypes = [
	{ id: 'proxy', title: 'Проксі на порт', description: 'Node.js, Docker, будь-який HTTP-сервіс' },
	{ id: 'static', title: 'Статичні файли', description: 'HTML, зібраний фронтенд' },
	{ id: 'php', title: 'PHP-FPM', description: 'WordPress, Laravel (спільний пул php-fpm)' },
] as const;

const defaultValues: CreateSiteRequest = { kind: 'proxy', domains: [], port: 4000, root: '/var/www/html', https: true, websocket: true, maxBody: '20m', isEnabled: true };

// For projects the "Domains" page is simpler (it follows the project's port and issues SSL);
// this form writes a plain nginx site by hand.
export default function NewSitePage() {
	const form = useForm<CreateSiteRequest>({ resolver: zodResolver(createSiteRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as CreateSiteRequest;
	const { data: projects } = useProjects();
	const preview = usePreview('/nginx/sites/preview', values, createSiteRequestSchema.safeParse(values).success);
	const create = useCreateSite();
	const navigate = useNavigate();
	const notify = useNotify();
	const [formError, setFormError] = useState<string | null>(null);
	const ports = (projects ?? []).flatMap((project) => project.ports.filter((port) => port.protocol === 'tcp').map((port) => ({ project: project.name, port: port.port })));

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			await create.mutateAsync(data);
			notify({ type: 'success', title: `Сайт ${data.domains[0]} створено`, message: 'nginx перезавантажено' });
			void navigate(`/web-servers?file=${encodeURIComponent(`${data.domains[0]}.conf`)}`);
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const aside = (
		<>
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
			<p className="text-xs text-base-content/50">Перед застосуванням виконується nginx -t. Якщо перевірка не пройде, зміни не застосуються.</p>
		</>
	);
	const domainsField = <Controller control={control} name="domains" render={({ field }) => <input type="text" className={`input input-sm w-full bg-base-300 font-mono ${errors.domains ? 'input-error' : ''}`} placeholder="app.example.com www.app.example.com" defaultValue={field.value.join(' ')} onBlur={field.onBlur} onChange={(event) => field.onChange(event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean))} />} />;
	const domainsError = errors.domains?.message ?? (Array.isArray(errors.domains) ? (errors.domains as ({ message?: string } | undefined)[]).find((item) => item?.message)?.message : undefined);

	return (
		<FormPage backTo="/web-servers" backLabel="Веб-сервери" title="Новий сайт nginx" submitLabel="Створити й застосувати" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Тип сайту">
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4">
					{siteTypes.map((type) => (
						<label key={type.id} className="flex flex-col gap-1 p-4 rounded-box border border-base-content/10 cursor-pointer hover:border-base-content/25 has-checked:border-primary has-checked:bg-primary/10">
							<span className="flex items-center justify-between text-sm font-semibold">
								{type.title}
								<input type="radio" value={type.id} className="radio radio-xs radio-primary" {...register('kind')} />
							</span>
							<span className="text-xs text-base-content/50">{type.description}</span>
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title="Основне">
				<FormField label="Домени" hint="Через пробіл. Перший стане назвою файлу конфігурації" error={domainsError}>
					{domainsField}
				</FormField>
				{values.kind === 'proxy'
					? (
							<FormField label="Куди проксувати" hint="Порт на 127.0.0.1" error={errors.port?.message}>
								<div className="flex items-center gap-2">
									<input type="number" className="input input-sm w-28 bg-base-300 font-mono" {...register('port', { valueAsNumber: true })} />
									<select className="select select-sm w-56 bg-base-300" aria-label="Порт проекту" value="" onChange={(event) => form.setValue('port', Number(event.target.value), { shouldValidate: true })}>
										<option value="">Порт проекту…</option>
										{ports.map((item) => <option key={`${item.project}/${item.port}`} value={item.port}>{`${item.project} — ${item.port}`}</option>)}
									</select>
								</div>
							</FormField>
						)
					: (
							<FormField label="Тека сайту" hint="Звідки nginx віддаватиме файли" error={errors.root?.message}>
								<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" {...register('root')} />
							</FormField>
						)}
			</FormSection>

			<FormSection title="Параметри">
				<FormField label="HTTPS" hint="Місце для сертифіката (/.well-known); сам сертифікат випускається на сторінці «Домени»">
					<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="HTTPS" {...register('https')} />
				</FormField>
				{values.kind === 'proxy' && (
					<FormField label="WebSocket" hint="Заголовки Upgrade і Connection для проксі">
						<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="WebSocket" {...register('websocket')} />
					</FormField>
				)}
				<FormField label="Максимальний розмір запиту" hint="client_max_body_size, для завантаження файлів">
					<select className="select select-sm w-40 bg-base-300" {...register('maxBody')}>
						<option value="1m">1 МБ</option>
						<option value="20m">20 МБ</option>
						<option value="100m">100 МБ</option>
						<option value="1g">1 ГБ</option>
					</select>
				</FormField>
				<FormField label="Увімкнути одразу" hint="Створити посилання в sites-enabled">
					<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Увімкнути одразу" {...register('isEnabled')} />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
