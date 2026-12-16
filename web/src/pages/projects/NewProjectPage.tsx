import { useState } from 'react';
import type { IconType } from 'react-icons';
import { TbBrandDocker, TbCheck, TbDeviceGamepad2, TbWorldWww } from 'react-icons/tb';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
type Category = 'web' | 'game' | 'docker';

const categories: { id: Category; title: string; description: string; icon: IconType }[] = [
	{ id: 'web', title: 'Сайт або застосунок', description: 'PHP, Node.js, статичний сайт', icon: TbWorldWww },
	{ id: 'game', title: 'Ігровий сервер', description: 'Counter-Strike 2, Minecraft', icon: TbDeviceGamepad2 },
	{ id: 'docker', title: 'Docker Compose', description: 'Будь-який стек з compose.yaml', icon: TbBrandDocker },
];

// Next free port from the range of each project type (see Firewall → Ports).
const portByCategory: Record<Category, string> = {
	web: '4001',
	game: '27030',
	docker: '3002',
};

function CategoryIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-5" />;
}

function WebFields() {
	return (
		<FormSection title="Сайт або застосунок">
			<FormField label="Середовище">
				<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="node">
					<option value="node">Node.js 22</option>
					<option value="php">PHP 8.3 (php-fpm)</option>
					<option value="static">Статичний сайт</option>
				</select>
			</FormField>
			<FormField label="Git-репозиторій" hint="Звідки забирати код при деплої. Можна залишити порожнім">
				<input type="text" className="input input-sm w-full bg-base-300 font-mono" placeholder="git@github.com:user/repo.git" />
			</FormField>
			<FormField label="Гілка">
				<input type="text" className="input input-sm w-40 bg-base-300 font-mono" defaultValue="main" />
			</FormField>
			<FormField label="Команда запуску" hint="Для Node.js. Порт передається у змінній PORT">
				<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" defaultValue="npm run start" />
			</FormField>
			<FormField label="Домен" hint="Необов'язково. Можна додати пізніше на сторінці «Домени»">
				<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="app.example.com" />
				<label className="flex items-center gap-2 text-sm cursor-pointer">
					<input type="checkbox" className="checkbox checkbox-xs" defaultChecked />
					Випустити SSL-сертифікат Let's Encrypt
				</label>
			</FormField>
		</FormSection>
	);
}

function GameFields() {
	return (
		<FormSection title="Ігровий сервер">
			<FormField label="Гра">
				<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="cs2">
					<option value="cs2">Counter-Strike 2 (SteamCMD)</option>
					<option value="minecraft-paper">Minecraft — Paper 1.21</option>
					<option value="minecraft-vanilla">Minecraft — Vanilla 1.21</option>
				</select>
			</FormField>
			<FormField label="Назва сервера" hint="Показується в списку серверів гри">
				<input type="text" className="input input-sm w-full max-w-sm bg-base-300" defaultValue="Retake | 5v5 | example.com" />
			</FormField>
			<FormField label="Максимум гравців">
				<input type="number" className="input input-sm w-28 bg-base-300" defaultValue={10} />
			</FormField>
			<FormField label="Стартова мапа">
				<input type="text" className="input input-sm w-48 bg-base-300 font-mono" defaultValue="de_mirage" />
			</FormField>
			<FormField label="Токен GSLT" hint="Steam Game Server Login Token. Без нього сервер не потрапить у публічний список">
				<input type="password" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="Вставте токен" />
			</FormField>
		</FormSection>
	);
}

function DockerFields() {
	return (
		<FormSection title="Docker Compose">
			<FormField label="compose.yaml" hint="Вставте файл або вкажіть репозиторій, де він лежить">
				<textarea className="textarea textarea-sm w-full bg-base-300 font-mono" rows={8} defaultValue={'services:\n  app:\n    image: grafana/grafana:11\n    ports:\n      - "127.0.0.1:${PORT}:3000"\n    restart: unless-stopped'} />
			</FormField>
			<FormField label="Домен" hint="Необов'язково: nginx проксуватиме домен на порт проекту">
				<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="grafana.example.com" />
			</FormField>
		</FormSection>
	);
}

export default function NewProjectPage() {
	const [category, setCategory] = useState<Category>('game');
	const [name, setName] = useState('cs2-retake');

	const slug = name.trim() || 'project';
	const directory = category === 'web' ? `/var/www/${slug}` : `/srv/${slug}`;
	const port = portByCategory[category];
	const isPublicPort = category === 'game';

	const plan = [
		`Користувач Linux ${slug} (без входу, nologin)`,
		`Тека ${directory}, власник ${slug}`,
		`Сервіс systemd ${slug}.service від імені ${slug}`,
		isPublicPort ? `Порт ${port} (tcp/udp), відкритий у файрволі` : `Порт ${port} на 127.0.0.1, ззовні закритий`,
		category === 'game' ? 'Встановлення сервера гри через SteamCMD' : 'nginx-сайт з проксі на порт, якщо вказано домен',
		'Щоденні резервні копії теки проекту',
	];

	const aside = (
		<>
			<PreviewCard title="Що буде створено">
				<ul className="flex flex-col gap-2 text-sm">
					{plan.map((step) => (
						<li key={step} className="flex gap-2">
							<TbCheck className="size-4 shrink-0 mt-0.5 text-success" />
							<span className="text-base-content/80">{step}</span>
						</li>
					))}
				</ul>
			</PreviewCard>
			<p className="text-xs text-base-content/50">Кожен проект працює від окремого користувача: якщо його зламають, решта сервера лишиться недоступною.</p>
		</>
	);

	return (
		<FormPage backTo="/projects" backLabel="Проекти" title="Новий проект" submitLabel="Створити проект" confirmAction={`Створити проект ${slug}: користувача, теку, сервіс і правило файрвола`} aside={aside}>
			<FormSection title="Тип проекту">
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4">
					{categories.map((item) => (
						<label key={item.id} className={`flex flex-col gap-2 p-4 rounded-box border cursor-pointer ${category === item.id ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
							<span className="flex items-center justify-between">
								<span className={category === item.id ? 'text-primary' : 'text-base-content/70'}>
									<CategoryIcon icon={item.icon} />
								</span>
								<input type="radio" name="category" className="radio radio-xs radio-primary" checked={category === item.id} onChange={() => setCategory(item.id)} />
							</span>
							<span className="text-sm font-semibold">{item.title}</span>
							<span className="text-xs text-base-content/50">{item.description}</span>
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title="Основне">
				<FormField label="Назва" hint="Латиниця, цифри й дефіс. Стане ім'ям користувача, теки та сервісу">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" value={name} onChange={(event) => setName(event.target.value)} />
				</FormField>
			</FormSection>

			{category === 'web' && <WebFields />}
			{category === 'game' && <GameFields />}
			{category === 'docker' && <DockerFields />}

			<FormSection title="Мережа" description="Порт видається з діапазону, закріпленого за цим типом проектів">
				<FormField label="Порт">
					<div className="flex items-center gap-3">
						<input type="number" className="input input-sm w-28 bg-base-300 font-mono" value={port} readOnly />
						<span className="text-xs text-base-content/50">наступний вільний</span>
					</div>
				</FormField>
				<FormField label="Файрвол">
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="checkbox" className="checkbox checkbox-xs" checked={isPublicPort} readOnly />
						Відкрити порт з інтернету
					</label>
				</FormField>
			</FormSection>

			<FormSection title="Ресурси" description="Обмеження через systemd, щоб один проект не забрав увесь сервер">
				<FormField label="Пам'ять">
					<select className="select select-sm w-40 bg-base-300" defaultValue="4096">
						<option value="0">Без обмежень</option>
						<option value="1024">1 ГБ</option>
						<option value="2048">2 ГБ</option>
						<option value="4096">4 ГБ</option>
					</select>
				</FormField>
				<FormField label="Процесор">
					<select className="select select-sm w-40 bg-base-300" defaultValue="200">
						<option value="0">Без обмежень</option>
						<option value="100">1 ядро</option>
						<option value="200">2 ядра</option>
					</select>
				</FormField>
				<FormField label="Автозапуск" hint="Запускати разом із сервером">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Автозапуск" />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
