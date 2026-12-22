import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { TbAlertTriangle, TbCheck } from 'react-icons/tb';
import { useNavigate, useSearchParams } from 'react-router';
import { addSshKeyRequestSchema, sshPublicKeySchema } from 'swebpanel-shared';
import type { AddSshKeyRequest } from 'swebpanel-shared';
import { useCurrentUser } from '../../api/auth';
import { parseSshKey, useAddSshKey } from '../../api/ssh';
import { useUsers } from '../../api/users';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';
import { applyServerErrors } from '../../components/form/serverErrors';
import { useNotify } from '../../components/notifications/context';

// What the server makes of the pasted key (type, comment, fingerprint), shown as it is typed.
function useParsedKey(key: string) {
	const [debounced, setDebounced] = useState(key);
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(key.trim()), 300);
		return () => clearTimeout(timer);
	}, [key]);

	return useQuery({
		queryKey: ['ssh-key-parse', debounced],
		queryFn: () => parseSshKey(debounced),
		enabled: sshPublicKeySchema.safeParse(debounced).success,
		placeholderData: keepPreviousData,
		retry: false,
	});
}

function ParsedKey({ keyText }: { keyText: string }) {
	const { data, isError } = useParsedKey(keyText);
	if (keyText.trim() === '') {
		return <p className="text-xs text-base-content/50">Вставте ключ, щоб перевірити його.</p>;
	}
	if (isError || !data || !sshPublicKeySchema.safeParse(keyText).success) {
		return <p className="text-xs text-error">Ключ не розпізнано</p>;
	}
	return (
		<div className="flex flex-col gap-2 p-3 rounded-box bg-base-200 text-sm">
			{data.isWeak
				? <div className="flex items-center gap-2 text-warning"><TbAlertTriangle className="size-4" />Застарілий алгоритм, краще ED25519</div>
				: <div className="flex items-center gap-2 text-success"><TbCheck className="size-4" />Ключ коректний</div>}
			<div className="flex justify-between gap-2">
				<span className="text-base-content/50">Тип</span>
				<span className="font-mono">{data.bits ? `${data.type} ${data.bits}` : data.type}</span>
			</div>
			<div className="flex justify-between gap-2">
				<span className="text-base-content/50">Коментар</span>
				<span className="font-mono truncate">{data.comment || '—'}</span>
			</div>
			<div className="flex flex-col gap-1">
				<span className="text-base-content/50">Відбиток</span>
				<span className="font-mono text-xs break-all">{data.fingerprint}</span>
			</div>
		</div>
	);
}

export default function NewSshKeyPage() {
	const [searchParams] = useSearchParams();
	const { data: me } = useCurrentUser();
	const { data: users = [] } = useUsers();
	const owners = users.filter((user) => user.kind === 'admin' || user.kind === 'regular').map((user) => user.login);
	const defaultValues: AddSshKeyRequest = { user: searchParams.get('user') || me?.login || '', key: '', name: '', from: '', noForwarding: false, expiresAt: '' };

	const form = useForm<AddSshKeyRequest>({ resolver: zodResolver(addSshKeyRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, formState: { errors, isSubmitting } } = form;
	const keyText = useWatch({ control, name: 'key' });
	const user = useWatch({ control, name: 'user' });
	const add = useAddSshKey();
	const navigate = useNavigate();
	const notify = useNotify();
	const [formError, setFormError] = useState<string | null>(null);
	const userOptions = owners.includes(user) || user === '' ? owners : [...owners, user];

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			await add.mutateAsync(data);
			notify({ type: 'success', title: `Ключ додано користувачу ${data.user}` });
			void navigate(`/ssh-keys?user=${encodeURIComponent(data.user)}`);
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const aside = (
		<>
			<PreviewCard title="Розпізнаний ключ">
				<ParsedKey keyText={keyText} />
			</PreviewCard>
			<p className="text-xs text-base-content/50">Додається в кінець ~/.ssh/authorized_keys вибраного користувача. Права на теку й файл виставляються автоматично (700 і 600).</p>
		</>
	);

	return (
		<FormPage backTo="/ssh-keys" backLabel="SSH ключі" title="Новий SSH-ключ" submitLabel="Додати ключ" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Ключ">
				<FormField label="Користувач" hint="Для сервісних користувачів (nologin) ключі не додаються" error={errors.user?.message}>
					<select className="select select-sm w-full max-w-sm bg-base-300 font-mono" {...register('user')}>
						{userOptions.map((login) => <option key={login} value={login}>{login}</option>)}
					</select>
				</FormField>
				<FormField label="Публічний ключ" hint="Вміст файлу ~/.ssh/id_ed25519.pub на вашому комп'ютері" error={errors.key?.message}>
					<textarea className={`textarea textarea-sm w-full bg-base-300 font-mono text-xs ${errors.key ? 'textarea-error' : ''}`} rows={4} placeholder="ssh-ed25519 AAAA… you@laptop" spellCheck={false} {...register('key')} />
				</FormField>
				<FormField label="Назва" hint="За замовчуванням береться з коментаря ключа" error={errors.name?.message}>
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300" placeholder="maxim@new-laptop" {...register('name')} />
				</FormField>
			</FormSection>

			<FormSection title="Обмеження" description="Необов'язково. Записуються як опції перед ключем в authorized_keys">
				<FormField label="Лише з адрес" hint="from=. Інші адреси з цим ключем не пустить" error={errors.from?.message}>
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="10.0.0.0/24, 203.0.113.50" {...register('from')} />
				</FormField>
				<FormField label="Без переадресації" hint="no-port-forwarding, no-agent-forwarding, no-X11-forwarding">
					<input type="checkbox" className="toggle toggle-sm" aria-label="Заборонити переадресацію" {...register('noForwarding')} />
				</FormField>
				<FormField label="Діє до" hint="expiry-time. Порожньо — безстроково" error={errors.expiresAt?.message}>
					<input type="date" className="input input-sm w-44 bg-base-300" {...register('expiresAt')} />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
