import { TbAlertTriangle, TbCheck } from 'react-icons/tb';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
const records = [
	{ type: 'A', name: 'retake.example.com', value: '203.0.113.24', isOk: true },
	{ type: 'AAAA', name: 'retake.example.com', value: '2001:db8::24', isOk: false },
];

export default function NewDomainPage() {
	const aside = (
		<PreviewCard title="DNS-записи">
			<p className="text-xs text-base-content/50">Додайте їх у панелі вашого реєстратора доменів.</p>
			<div className="flex flex-col gap-2">
				{records.map((record) => (
					<div key={record.type} className="flex flex-col gap-1 p-3 rounded-box bg-base-200 text-xs">
						<div className="flex items-center justify-between">
							<span className="badge badge-ghost badge-sm font-mono">{record.type}</span>
							{record.isOk
								? <span className="flex items-center gap-1 text-success"><TbCheck className="size-3.5" />Знайдено</span>
								: <span className="flex items-center gap-1 text-warning"><TbAlertTriangle className="size-3.5" />Не знайдено</span>}
						</div>
						<span className="font-mono text-base-content/70">{record.name}</span>
						<span className="font-mono">{record.value}</span>
					</div>
				))}
			</div>
			<button className="btn btn-neutral btn-xs self-start">Перевірити DNS ще раз</button>
		</PreviewCard>
	);

	return (
		<FormPage backTo="/domains" backLabel="Домени" title="Новий домен" submitLabel="Додати домен" confirmAction="Додати домен retake.example.com, налаштувати nginx і випустити SSL" aside={aside}>
			<FormSection title="Домен">
				<FormField label="Ім'я домену">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" defaultValue="retake.example.com" />
				</FormField>
				<FormField label="Проект" hint="Куди nginx спрямовуватиме запити">
					<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="example.com">
						<option value="example.com">example.com</option>
						<option value="example-api">example-api</option>
						<option value="docs">docs</option>
						<option value="monitoring">monitoring</option>
					</select>
				</FormField>
				<FormField label="Варіант з www" hint="Також обслуговувати www.retake.example.com">
					<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="redirect">
						<option value="none">Не додавати</option>
						<option value="redirect">Переадресовувати www на основний домен</option>
						<option value="alias">Обслуговувати обидва</option>
					</select>
				</FormField>
			</FormSection>

			<FormSection title="HTTPS">
				<FormField label="SSL-сертифікат" hint="Let's Encrypt, автооновлення за 30 днів до закінчення">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Випустити SSL-сертифікат" />
				</FormField>
				<FormField label="Переадресація на HTTPS" hint="http:// автоматично веде на https://">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Переадресація на HTTPS" />
				</FormField>
				<FormField label="HSTS" hint="Браузер запам'ятає, що сайт лише HTTPS. Важко скасувати, вмикайте, коли все перевірено">
					<input type="checkbox" className="toggle toggle-sm" aria-label="HSTS" />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
