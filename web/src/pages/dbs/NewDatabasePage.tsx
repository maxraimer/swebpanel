import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { IconType } from 'react-icons';
import { TbAlertTriangle, TbArrowLeft, TbBrandMysql, TbCircleCheck, TbCopy, TbDatabase, TbLeaf } from 'react-icons/tb';
import { Link, useSearchParams } from 'react-router';
import { createDatabaseRequestSchema } from 'swebpanel-shared';
import type { CreateDatabaseRequest, CreatedDatabase, DbEngine } from 'swebpanel-shared';
import { useCreateDatabase, useDatabases } from '../../api/databases';
import { useProjects } from '../../api/projects';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';
import { useNotify } from '../../components/notifications/context';
import { copyText } from '../../utils/clipboard';

const engines: { id: DbEngine; title: string; icon: IconType }[] = [
	{ id: 'postgres', title: 'PostgreSQL', icon: TbDatabase },
	{ id: 'mysql', title: 'MySQL / MariaDB', icon: TbBrandMysql },
	{ id: 'mongo', title: 'MongoDB', icon: TbLeaf },
];

const installHints: Record<DbEngine, string> = { postgres: 'apt install postgresql', mysql: 'apt install mariadb-server', mongo: 'apt install mongodb-org' };

function connectionPreview(engine: DbEngine, name: string): string {
	const base = `${name || 'назва'}:••••••••@127.0.0.1`;
	if (engine === 'mongo') {
		return `mongodb://${base}:27017/${name || 'назва'}?authSource=${name || 'назва'}`;
	}
	return engine === 'postgres' ? `postgresql://${base}:5432/${name || 'назва'}` : `mysql://${base}:3306/${name || 'назва'}`;
}

function EngineIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-5" />;
}

function CopyRow({ label, value }: { label: string; value: string }) {
	const notify = useNotify();

	return (
		<FormField label={label}>
			<div className="flex items-start gap-2 p-3 rounded-box bg-base-200 w-full">
				<span className="flex-1 min-w-0 font-mono text-xs break-all">{value}</span>
				<button type="button" className="btn btn-ghost btn-xs btn-square" aria-label={`Копіювати: ${label}`} title="Копіювати" onClick={() => void copyText(value).then(() => notify({ type: 'info', title: 'Скопійовано' }))}>
					<TbCopy className="size-3.5" />
				</button>
			</div>
		</FormField>
	);
}

// The password exists only in this answer: the panel doesn't store it.
function Created({ name, result }: { name: string; result: CreatedDatabase }) {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-auto p-6">
				<div className="flex flex-col gap-4 max-w-3xl">
					<div className="flex items-center gap-3">
						<TbCircleCheck className="size-6 text-success" />
						<h1 className="text-lg font-semibold">{`Базу ${name} створено`}</h1>
					</div>
					<div role="alert" className="alert alert-warning alert-soft text-sm">
						<TbAlertTriangle className="size-4" />
						Пароль показано один раз: панель його не зберігає. Збережіть його зараз.
					</div>
					<FormSection title="Підключення">
						<CopyRow label="Рядок підключення" value={result.connectionString} />
						<CopyRow label="Пароль" value={result.password} />
						{result.envFile && (
							<FormField label="Проект" hint="Сервіс проекту перезапущено, щоб він прочитав нове значення">
								<span className="text-sm">
									{'DATABASE_URL записано в '}
									<span className="font-mono">{result.envFile}</span>
								</span>
							</FormField>
						)}
					</FormSection>
					<Link to="/dbs" className="btn btn-primary btn-sm self-start">
						<TbArrowLeft className="size-4" />
						До списку баз
					</Link>
				</div>
			</div>
		</div>
	);
}

export default function NewDatabasePage() {
	const [searchParams] = useSearchParams();
	const defaultValues: CreateDatabaseRequest = { engine: 'postgres', name: '', project: searchParams.get('project') ?? '' };
	const form = useForm<CreateDatabaseRequest>({ resolver: zodResolver(createDatabaseRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, setValue, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as CreateDatabaseRequest;
	const { data } = useDatabases();
	const { data: projects } = useProjects();
	const preview = usePreview('/databases/preview', values, createDatabaseRequestSchema.safeParse(values).success);
	const create = useCreateDatabase();
	const [formError, setFormError] = useState<string | null>(null);
	const [created, setCreated] = useState<{ name: string; result: CreatedDatabase } | null>(null);
	const server = data?.servers.find((item) => item.engine === values.engine);

	const onSubmit = form.handleSubmit(async (body) => {
		setFormError(null);
		try {
			setCreated({ name: body.name, result: await create.mutateAsync(body) });
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	if (created) {
		return <Created name={created.name} result={created.result} />;
	}

	const connection = connectionPreview(values.engine, values.name);
	const aside = (
		<>
			{server && !server.isInstalled && (
				<div role="alert" className="alert alert-warning alert-soft text-sm">
					<TbAlertTriangle className="size-4" />
					{`${server.title} не встановлено: ${installHints[server.engine]}`}
				</div>
			)}
			{server?.isInstalled === true && server.note !== '' && (
				<div role="alert" className="alert alert-warning alert-soft text-sm">
					<TbAlertTriangle className="size-4" />
					{server.note}
				</div>
			)}
			{server?.isInstalled === true && !server.isRunning && (
				<div role="alert" className="alert alert-warning alert-soft text-sm">
					<TbAlertTriangle className="size-4" />
					{`${server.title} зупинено: запустіть його на сторінці «Бази даних»`}
				</div>
			)}
			<PreviewCard title="Рядок підключення" code={connection} />
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
		</>
	);

	return (
		<FormPage backTo="/dbs" backLabel="Бази даних" title="Нова база даних" submitLabel="Створити базу" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="СУБД">
				<div className="grid grid-cols-3 gap-3 py-4">
					{engines.map((item) => (
						<label key={item.id} className={`flex items-center gap-3 p-3 rounded-box border cursor-pointer ${values.engine === item.id ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
							<span className={values.engine === item.id ? 'text-primary' : 'text-base-content/60'}>
								<EngineIcon icon={item.icon} />
							</span>
							<span className="flex-1 text-sm font-semibold">{item.title}</span>
							<input type="radio" className="radio radio-xs radio-primary" checked={values.engine === item.id} onChange={() => setValue('engine', item.id, { shouldValidate: true })} />
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title="База" description="Створюється разом з користувачем з тим самим ім'ям і правами лише на неї">
				<FormField label="Назва" hint="Малі латинські літери, цифри й «_»" error={errors.name?.message}>
					<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.name ? 'input-error' : ''}`} placeholder="shop" autoComplete="off" {...register('name')} />
				</FormField>
				<FormField label="Проект" hint="DATABASE_URL буде записано в .env проекту, а сервіс перезапущено" error={errors.project?.message}>
					<select className="select select-sm w-full max-w-sm bg-base-300" {...register('project')}>
						<option value="">Без проекту</option>
						{(projects ?? []).map((project) => <option key={project.name} value={project.name}>{project.name}</option>)}
					</select>
				</FormField>
			</FormSection>
		</FormPage>
	);
}
