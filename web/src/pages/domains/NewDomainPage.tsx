import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { TbAlertTriangle, TbCheck } from 'react-icons/tb';
import { useNavigate, useSearchParams } from 'react-router';
import { createDomainRequestSchema } from 'swebpanel-shared';
import type { CreateDomainRequest } from 'swebpanel-shared';
import { useCreateDomain, useDnsCheck } from '../../api/domains';
import { useProjects } from '../../api/projects';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';
import { useDebounced } from '../../hooks/useDebounced';

function DnsRecords({ name }: { name: string }) {
	const debounced = useDebounced(name, 800);
	const isValid = createDomainRequestSchema.shape.name.safeParse(debounced).success;
	const { data, isFetching, refetch } = useDnsCheck(debounced, isValid);

	return (
		<PreviewCard title="DNS-записи">
			<p className="text-xs text-base-content/50">Додайте їх у панелі вашого реєстратора доменів. Сертифікат випуститься лише коли домен вказує на сервер.</p>
			{!isValid && <p className="text-xs text-base-content/40">Введіть домен, щоб перевірити.</p>}
			<div className="flex flex-col gap-2">
				{data?.records.map((record) => (
					<div key={record.type} className="flex flex-col gap-1 p-3 rounded-box bg-base-200 text-xs">
						<div className="flex items-center justify-between">
							<span className="badge badge-ghost badge-sm font-mono">{record.type}</span>
							{record.ok
								? <span className="flex items-center gap-1 text-success"><TbCheck className="size-3.5" />Знайдено</span>
								: <span className="flex items-center gap-1 text-warning" title={record.found.join(', ')}><TbAlertTriangle className="size-3.5" />{record.found.length > 0 ? `Зараз: ${record.found.join(', ')}` : 'Не знайдено'}</span>}
						</div>
						<span className="font-mono text-base-content/70">{record.name}</span>
						<span className="font-mono">{record.expected}</span>
					</div>
				))}
			</div>
			{isValid && (
				<button type="button" className="btn btn-neutral btn-xs self-start" disabled={isFetching} onClick={() => void refetch()}>
					{isFetching && <span className="loading loading-spinner loading-xs" />}
					Перевірити DNS ще раз
				</button>
			)}
		</PreviewCard>
	);
}

export default function NewDomainPage() {
	const [searchParams] = useSearchParams();
	const defaultValues: CreateDomainRequest = { name: '', project: searchParams.get('project') ?? '', port: 4000, www: 'redirect', https: true, hsts: false };
	const form = useForm<CreateDomainRequest>({ resolver: zodResolver(createDomainRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as CreateDomainRequest;
	const { data: projects } = useProjects();
	const webProjects = (projects ?? []).filter((project) => project.category !== 'game');
	const preview = usePreview('/domains/preview', values, createDomainRequestSchema.safeParse(values).success);
	const create = useCreateDomain();
	const navigate = useNavigate();
	const [formError, setFormError] = useState<string | null>(null);

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			const { jobId } = await create.mutateAsync(data);
			void navigate(`/jobs/${jobId}`);
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const aside = (
		<>
			<DnsRecords name={values.name} />
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
		</>
	);

	return (
		<FormPage backTo="/domains" backLabel="Домени" title="Новий домен" submitLabel="Додати домен" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Домен">
				<FormField label="Ім'я домену" error={errors.name?.message}>
					<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.name ? 'input-error' : ''}`} placeholder="app.example.com" autoComplete="off" {...register('name')} />
				</FormField>
				<FormField label="Проект" hint="Куди nginx спрямовуватиме запити" error={errors.project?.message}>
					<select className="select select-sm w-full max-w-sm bg-base-300" {...register('project')}>
						<option value="">Інше: порт на цьому сервері</option>
						{webProjects.map((project) => <option key={project.name} value={project.name}>{project.name}</option>)}
					</select>
				</FormField>
				{values.project === '' && (
					<FormField label="Порт" hint="Сервіс на 127.0.0.1, якому nginx передасть запити" error={errors.port?.message}>
						<input type="number" className="input input-sm w-28 bg-base-300 font-mono" {...register('port', { valueAsNumber: true })} />
					</FormField>
				)}
				<FormField label="Варіант з www" hint={`Також обслуговувати www.${values.name || 'домен'}`}>
					<select className="select select-sm w-full max-w-sm bg-base-300" {...register('www')}>
						<option value="none">Не додавати</option>
						<option value="redirect">Переадресовувати www на основний домен</option>
						<option value="alias">Обслуговувати обидва</option>
					</select>
				</FormField>
			</FormSection>

			<FormSection title="HTTPS">
				<FormField label="SSL-сертифікат" hint="Let's Encrypt, з переадресацією http:// на https://; certbot оновлює його сам">
					<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Випустити SSL-сертифікат" {...register('https')} />
				</FormField>
				<FormField label="HSTS" hint="Браузер запам'ятає, що сайт лише HTTPS. Важко скасувати, вмикайте, коли все перевірено">
					<input type="checkbox" className="toggle toggle-sm" aria-label="HSTS" {...register('hsts')} />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
