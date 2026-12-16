import { TbCheck } from 'react-icons/tb';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
export default function NewSshKeyPage() {
	const aside = (
		<>
			<PreviewCard title="Розпізнаний ключ">
				<div className="flex flex-col gap-2 p-3 rounded-box bg-base-200 text-sm">
					<div className="flex items-center gap-2 text-success">
						<TbCheck className="size-4" />
						Ключ коректний
					</div>
					<div className="flex justify-between gap-2">
						<span className="text-base-content/50">Тип</span>
						<span className="font-mono">ED25519</span>
					</div>
					<div className="flex justify-between gap-2">
						<span className="text-base-content/50">Коментар</span>
						<span className="font-mono">maxim@new-laptop</span>
					</div>
					<div className="flex flex-col gap-1">
						<span className="text-base-content/50">Відбиток</span>
						<span className="font-mono text-xs break-all">SHA256:Wm3Xq8Rp2Lc9Tv5Yb1Nh7Kd4Fs0Gj6Ue2Oa8Ix3PzQk</span>
					</div>
				</div>
			</PreviewCard>
			<p className="text-xs text-base-content/50">Додається в кінець ~/.ssh/authorized_keys вибраного користувача. Права на файл виправляються автоматично (600).</p>
		</>
	);

	return (
		<FormPage backTo="/ssh-keys" backLabel="SSH ключі" title="Новий SSH-ключ" submitLabel="Додати ключ" confirmAction="Додати SSH-ключ maxim@new-laptop для користувача maxim" aside={aside}>
			<FormSection title="Ключ">
				<FormField label="Користувач" hint="Для сервісних користувачів (nologin) ключі не додаються">
					<select className="select select-sm w-full max-w-sm bg-base-300 font-mono" defaultValue="maxim">
						<option value="maxim">maxim</option>
						<option value="deploy">deploy</option>
						<option value="backup">backup</option>
						<option value="root">root</option>
					</select>
				</FormField>
				<FormField label="Публічний ключ" hint="Вміст файлу ~/.ssh/id_ed25519.pub на вашому комп'ютері">
					<textarea className="textarea textarea-sm w-full bg-base-300 font-mono text-xs" rows={4} defaultValue="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK7v2mQ9xP4tR8sLc1Wn6Yb3Hd5Fj0Ge9Ua2Oi7Xz4Np maxim@new-laptop" />
				</FormField>
				<FormField label="Назва" hint="За замовчуванням береться з коментаря ключа">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300" defaultValue="maxim@new-laptop" />
				</FormField>
			</FormSection>

			<FormSection title="Обмеження" description="Необов'язково. Записуються як опції перед ключем в authorized_keys">
				<FormField label="Лише з адрес" hint="from=. Інші адреси з цим ключем не пустить">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="10.0.0.0/24, 203.0.113.50" />
				</FormField>
				<FormField label="Без переадресації" hint="no-port-forwarding, no-agent-forwarding, no-X11-forwarding">
					<input type="checkbox" className="toggle toggle-sm" aria-label="Заборонити переадресацію" />
				</FormField>
				<FormField label="Діє до" hint="expiry-time. Порожньо — безстроково">
					<input type="date" className="input input-sm w-44 bg-base-300" />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
