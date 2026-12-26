import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { backupScheduleSchema } from 'swebpanel-shared';
import type { BackupSchedule } from 'swebpanel-shared';
import { useBackups, useSaveBackupSchedule } from '../../api/backups';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';
import { applyServerErrors } from '../../components/form/serverErrors';
import { useNotify } from '../../components/notifications/context';
import { formatBytes } from '../../utils/format';

export default function BackupSchedulePage() {
	const { data } = useBackups();
	const form = useForm<BackupSchedule>({ resolver: zodResolver(backupScheduleSchema), mode: 'onTouched' });
	const { register, reset, formState: { errors, isSubmitting } } = form;
	const save = useSaveBackupSchedule();
	const notify = useNotify();
	const navigate = useNavigate();
	const [formError, setFormError] = useState<string | null>(null);
	const schedule = data?.schedule;

	// The form starts from the stored schedule once it has loaded.
	useEffect(() => {
		if (schedule) {
			reset(schedule);
		}
	}, [schedule, reset]);

	const onSubmit = form.handleSubmit(async (body) => {
		setFormError(null);
		try {
			await save.mutateAsync(body);
			notify({ type: 'success', title: 'Розклад збережено', message: body.isEnabled ? `Щодня о ${body.time}` : 'Копії лише вручну' });
			void navigate('/backups');
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const last = data?.backups.find((backup) => backup.state === 'done');
	const aside = (
		<>
			<PreviewCard title="Що потрапляє в копію">
				<ul className="flex flex-col gap-1 text-sm text-base-content/70">
					{data?.paths.map((path) => <li key={path} className="font-mono text-xs">{path}</li>)}
				</ul>
				<p className="text-xs text-base-content/50">node_modules і кеші не копіюються: їх відновить деплой.</p>
			</PreviewCard>
			<PreviewCard title="Місце">
				<p className="text-sm text-base-content/70">
					{last?.size ? `Остання копія — ${formatBytes(last.size)}. ` : ''}
					{data?.disk ? `Вільно ${formatBytes(data.disk.free)} у ${data.directory}.` : ''}
				</p>
				<p className="text-xs text-base-content/50">Копії лежать на цьому ж диску: завантажуйте важливі на інший комп'ютер.</p>
			</PreviewCard>
		</>
	);

	return (
		<FormPage backTo="/backups" backLabel="Резервні копії" title="Розклад копій" submitLabel="Зберегти" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Розклад">
				<FormField label="Щоденна копія" hint="Без розкладу копії створюються лише кнопкою">
					<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Щоденна копія" {...register('isEnabled')} />
				</FormField>
				<FormField label="Час" hint="За часовим поясом сервера (Налаштування)" error={errors.time?.message}>
					<input type="time" className={`input input-sm w-32 bg-base-300 ${errors.time ? 'input-error' : ''}`} {...register('time')} />
				</FormField>
				<FormField label="Зберігати" hint="Старші копії видаляються, остання успішна лишається завжди" error={errors.keepDays?.message}>
					<div className="flex items-center gap-2">
						<input type="number" className={`input input-sm w-24 bg-base-300 ${errors.keepDays ? 'input-error' : ''}`} {...register('keepDays', { valueAsNumber: true })} />
						<span className="text-sm text-base-content/60">днів</span>
					</div>
				</FormField>
			</FormSection>

			<FormSection title="Вміст" description="Також використовується для кнопки «Створити копію зараз»">
				<FormField label="Файли" hint="Теки проектів, nginx, сертифікати, PHP" error={errors.includeFiles?.message}>
					<input type="checkbox" className="toggle toggle-sm" aria-label="Файли" {...register('includeFiles')} />
				</FormField>
				<FormField label="Бази даних" hint="Дампи всіх баз PostgreSQL і MySQL">
					<input type="checkbox" className="toggle toggle-sm" aria-label="Бази даних" {...register('includeDatabases')} />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
