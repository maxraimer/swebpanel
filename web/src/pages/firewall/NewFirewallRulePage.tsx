import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
const actions = [
	{ id: 'allow', title: 'Дозволити', tone: 'radio-success' },
	{ id: 'deny', title: 'Заборонити', tone: 'radio-error' },
	{ id: 'limit', title: 'Обмежити', tone: 'radio-warning' },
];

export default function NewFirewallRulePage() {
	const aside = (
		<>
			<PreviewCard title="Команда" code={'ufw allow proto udp \\\n  from any to any port 27030 \\\n  comment \'Проект cs2-retake\''} />
			<PreviewCard title="Порт зараз">
				<p className="text-sm text-base-content/70">
					<span className="font-mono">27030/udp</span>
					{' закріплений за проектом '}
					<span className="font-mono">cs2-retake</span>
					, процес не запущений.
				</p>
			</PreviewCard>
		</>
	);

	return (
		<FormPage backTo="/firewall" backLabel="Файрвол" title="Нове правило" submitLabel="Додати правило" confirmAction="Додати правило файрвола: дозволити 27030/udp з будь-якої адреси" aside={aside}>
			<FormSection title="Правило">
				<FormField label="Дія" hint="«Обмежити» блокує адресу після 6 підключень за 30 секунд">
					<div className="flex gap-4">
						{actions.map((action) => (
							<label key={action.id} className="flex items-center gap-2 text-sm cursor-pointer">
								<input type="radio" name="action" className={`radio radio-xs ${action.tone}`} defaultChecked={action.id === 'allow'} />
								{action.title}
							</label>
						))}
					</div>
				</FormField>
				<FormField label="Напрямок">
					<div className="join">
						<button className="btn btn-sm join-item btn-primary" aria-pressed="true">Вхідні</button>
						<button className="btn btn-sm join-item btn-neutral" aria-pressed="false">Вихідні</button>
					</div>
				</FormField>
				<FormField label="Порт" hint="Один порт, список через кому або діапазон 27000:27099">
					<div className="flex items-center gap-2">
						<input type="text" className="input input-sm w-40 bg-base-300 font-mono" defaultValue="27030" />
						<select className="select select-sm w-28 bg-base-300" defaultValue="udp" aria-label="Протокол">
							<option value="tcp">TCP</option>
							<option value="udp">UDP</option>
							<option value="any">TCP і UDP</option>
						</select>
					</div>
				</FormField>
			</FormSection>

			<FormSection title="Звідки">
				<FormField label="Джерело" hint="IP-адреса або підмережа в нотації CIDR">
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="source" className="radio radio-xs" defaultChecked />
						Будь-яка адреса
					</label>
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="source" className="radio radio-xs" />
						Лише з адреси або мережі
					</label>
					<input type="text" className="input input-sm w-56 bg-base-300 font-mono" placeholder="10.0.0.0/24" disabled />
				</FormField>
			</FormSection>

			<FormSection title="Опис">
				<FormField label="Проект" hint="Правило видалиться разом з проектом">
					<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="cs2-retake">
						<option value="">Не прив'язувати</option>
						<option value="cs2">cs2</option>
						<option value="cs2-retake">cs2-retake</option>
						<option value="minecraft">minecraft</option>
						<option value="example-api">example-api</option>
					</select>
				</FormField>
				<FormField label="Коментар">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300" defaultValue="Проект cs2-retake" />
				</FormField>
				<FormField label="Увімкнути одразу">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Увімкнути одразу" />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
