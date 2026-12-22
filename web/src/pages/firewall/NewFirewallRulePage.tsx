import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { firewallRuleRequestSchema } from 'swebpanel-shared';
import type { FirewallRule, FirewallRuleRequest } from 'swebpanel-shared';
import { useFirewall, usePorts, useSaveRule } from '../../api/firewall';
import { useProjectNames } from '../../api/projects';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';
import { useNotify } from '../../components/notifications/context';

const actions = [
	{ id: 'allow', title: 'Дозволити', tone: 'radio-success' },
	{ id: 'deny', title: 'Заборонити', tone: 'radio-error' },
	{ id: 'limit', title: 'Обмежити', tone: 'radio-warning' },
] as const;

const emptyRule: FirewallRuleRequest = { action: 'allow', direction: 'in', port: '', protocol: 'tcp', source: 'any', comment: '', project: '', isEnabled: true };

function toRequest(rule: FirewallRule): FirewallRuleRequest {
	return { action: rule.action, direction: rule.direction, port: rule.port, protocol: rule.protocol, source: rule.source, comment: rule.comment, project: rule.project ?? '', isEnabled: rule.isEnabled };
}

// What listens on the port now, so the user sees what the rule will open or close.
function PortNow({ port, protocol }: { port: string; protocol: FirewallRuleRequest['protocol'] }) {
	const { data } = usePorts();
	const number = Number(port);
	if (!Number.isInteger(number) || number < 1) {
		return null;
	}
	const entries = (data?.ports ?? []).filter((entry) => entry.port === number && (protocol === 'any' || entry.protocol === protocol));
	return (
		<PreviewCard title="Порт зараз">
			<p className="text-sm text-base-content/70">
				{entries.length === 0 && 'Ніхто не слухає цей порт.'}
				{entries.map((entry) => (
					<span key={`${entry.protocol}/${entry.address}`} className="block">
						<span className="font-mono">{`${entry.port}/${entry.protocol}`}</span>
						{entry.process ? ` слухає ${entry.process.name} (${entry.address})` : ' — процес не запущений'}
						{entry.project ? `, проект ${entry.project}` : ''}
					</span>
				))}
			</p>
		</PreviewCard>
	);
}

function RuleForm({ editing }: { editing: FirewallRule | null }) {
	const form = useForm<FirewallRuleRequest>({ resolver: zodResolver(firewallRuleRequestSchema), defaultValues: editing ? toRequest(editing) : emptyRule, mode: 'onTouched' });
	const { register, control, setValue, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as FirewallRuleRequest;
	const [sourceMode, setSourceMode] = useState<'any' | 'address'>(editing && editing.source !== 'any' ? 'address' : 'any');
	const projects = useProjectNames();
	const preview = usePreview('/firewall/rules/preview', values, firewallRuleRequestSchema.safeParse(values).success);
	const save = useSaveRule();
	const navigate = useNavigate();
	const notify = useNotify();
	const [formError, setFormError] = useState<string | null>(null);

	function chooseSource(mode: 'any' | 'address') {
		setSourceMode(mode);
		setValue('source', mode === 'any' ? 'any' : '', { shouldValidate: mode === 'any' });
	}

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			await save.mutateAsync({ id: editing?.id ?? null, body: data });
			notify({ type: 'success', title: editing ? 'Правило змінено' : 'Правило додано', message: `${data.port}${data.protocol === 'any' ? '' : `/${data.protocol}`}` });
			void navigate('/firewall');
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	const aside = (
		<>
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
			<PortNow port={values.port} protocol={values.protocol} />
		</>
	);

	return (
		<FormPage backTo="/firewall" backLabel="Файрвол" title={editing ? 'Зміна правила' : 'Нове правило'} submitLabel={editing ? 'Зберегти правило' : 'Додати правило'} onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Правило">
				<FormField label="Дія" hint="«Обмежити» блокує адресу після 6 підключень за 30 секунд">
					<div className="flex gap-4">
						{actions.map((action) => (
							<label key={action.id} className="flex items-center gap-2 text-sm cursor-pointer">
								<input type="radio" value={action.id} className={`radio radio-xs ${action.tone}`} {...register('action')} />
								{action.title}
							</label>
						))}
					</div>
				</FormField>
				<FormField label="Напрямок">
					<div className="join">
						<button type="button" className={`btn btn-sm join-item ${values.direction === 'in' ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={values.direction === 'in'} onClick={() => setValue('direction', 'in')}>Вхідні</button>
						<button type="button" className={`btn btn-sm join-item ${values.direction === 'out' ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={values.direction === 'out'} onClick={() => setValue('direction', 'out')}>Вихідні</button>
					</div>
				</FormField>
				<FormField label="Порт" hint="Один порт, список через кому або діапазон 27000:27099" error={errors.port?.message ?? errors.protocol?.message}>
					<div className="flex items-center gap-2">
						<input type="text" className={`input input-sm w-40 bg-base-300 font-mono ${errors.port ? 'input-error' : ''}`} placeholder="27030" {...register('port')} />
						<select className="select select-sm w-28 bg-base-300" aria-label="Протокол" {...register('protocol')}>
							<option value="tcp">TCP</option>
							<option value="udp">UDP</option>
							<option value="any">TCP і UDP</option>
						</select>
					</div>
				</FormField>
			</FormSection>

			<FormSection title="Звідки">
				<FormField label="Джерело" hint="IP-адреса або підмережа в нотації CIDR" error={errors.source?.message}>
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="source-mode" className="radio radio-xs" checked={sourceMode === 'any'} onChange={() => chooseSource('any')} />
						Будь-яка адреса
					</label>
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="source-mode" className="radio radio-xs" checked={sourceMode === 'address'} onChange={() => chooseSource('address')} />
						Лише з адреси або мережі
					</label>
					<input type="text" className={`input input-sm w-56 bg-base-300 font-mono ${errors.source ? 'input-error' : ''}`} placeholder="10.0.0.0/24" disabled={sourceMode === 'any'} {...register('source')} />
				</FormField>
			</FormSection>

			<FormSection title="Опис">
				<FormField label="Проект" hint="Правило видалиться разом з проектом">
					<select className="select select-sm w-full max-w-sm bg-base-300" {...register('project')}>
						<option value="">Не прив'язувати</option>
						{projects.map((name) => <option key={name} value={name}>{name}</option>)}
					</select>
				</FormField>
				<FormField label="Коментар" error={errors.comment?.message}>
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300" placeholder="Проект cs2-retake" {...register('comment')} />
				</FormField>
				<FormField label="Увімкнути одразу">
					<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Увімкнути одразу" {...register('isEnabled')} />
				</FormField>
			</FormSection>
		</FormPage>
	);
}

export default function NewFirewallRulePage() {
	const [searchParams] = useSearchParams();
	const editId = searchParams.get('edit');
	const { data, isPending } = useFirewall();
	if (editId !== null && isPending) {
		return <div className="skeleton h-full w-full rounded-box" />;
	}
	const editing = editId === null ? null : data?.rules.find((rule) => rule.id === editId) ?? null;
	return <RuleForm key={editing?.id ?? 'new'} editing={editing} />;
}
