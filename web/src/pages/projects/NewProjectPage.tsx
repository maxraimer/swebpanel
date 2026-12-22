import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { IconType } from 'react-icons';
import { TbAlertTriangle, TbBrandDocker, TbDeviceGamepad2, TbWorldWww } from 'react-icons/tb';
import { useNavigate } from 'react-router';
import { createProjectRequestSchema } from 'swebpanel-shared';
import type { CreateProjectRequest, ProjectCategory, ProjectKind, ProjectSuggestion } from 'swebpanel-shared';
import { useCreateProject, useProjectSuggestion } from '../../api/projects';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewList from '../../components/form/PreviewList';
import { applyServerErrors } from '../../components/form/serverErrors';
import { usePreview } from '../../components/form/usePreview';

const categories: { id: ProjectCategory; title: string; description: string; icon: IconType; kind: ProjectKind }[] = [
	{ id: 'web', title: 'Сайт або застосунок', description: 'Node.js, PHP, статичний сайт, будь-яка програма', icon: TbWorldWww, kind: 'node' },
	{ id: 'game', title: 'Ігровий сервер', description: 'Minecraft (Paper), Counter-Strike 2', icon: TbDeviceGamepad2, kind: 'minecraft' },
	{ id: 'docker', title: 'Docker Compose', description: 'Будь-який стек з compose.yaml', icon: TbBrandDocker, kind: 'docker' },
];

const categoryOf: Record<ProjectKind, ProjectCategory> = { node: 'web', php: 'web', static: 'web', custom: 'web', docker: 'docker', minecraft: 'game', cs2: 'game' };

const defaultValues: CreateProjectRequest = {
	kind: 'node',
	name: '',
	repo: '',
	branch: 'main',
	startCommand: 'npm run start',
	buildCommand: '',
	compose: 'services:\n  app:\n    image: nginxdemos/hello\n    ports:\n      - "127.0.0.1:${PORT}:80"\n    restart: unless-stopped\n',
	domain: '',
	https: true,
	port: 4000,
	openFirewall: false,
	memoryMb: 0,
	cpuPercent: 0,
	autostart: true,
	game: { serverName: '', maxPlayers: 10, map: '', token: '' },
};

function CategoryIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-5" />;
}

// What the chosen kind needs on the server and isn't there yet.
function missingTool(kind: ProjectKind, hasDomain: boolean, installed: ProjectSuggestion['installed'] | undefined): string | null {
	if (!installed) {
		return null;
	}
	const needs: [boolean, string][] = [
		[kind === 'node' && !installed.node, 'Node.js не встановлено: apt install nodejs npm'],
		[kind === 'php' && !installed.php, 'PHP-FPM не встановлено: apt install php-fpm'],
		[kind === 'docker' && !installed.docker, 'Docker не встановлено: apt install docker.io docker-compose-v2'],
		[kind === 'minecraft' && !installed.java, 'Для Minecraft потрібна Java: apt install openjdk-21-jre-headless'],
		[kind === 'cs2' && !installed.steamcmd, 'Для CS2 потрібен SteamCMD: apt install steamcmd'],
		[(kind === 'static' || kind === 'php' || hasDomain) && !installed.nginx, 'nginx не встановлено: apt install nginx'],
	];
	return needs.find(([isMissing]) => isMissing)?.[1] ?? null;
}

export default function NewProjectPage() {
	const form = useForm<CreateProjectRequest>({ resolver: zodResolver(createProjectRequestSchema), defaultValues, mode: 'onTouched' });
	const { register, control, setValue, formState: { errors, isSubmitting } } = form;
	const values = useWatch({ control }) as CreateProjectRequest;
	const { data: suggestion } = useProjectSuggestion();
	const category = categoryOf[values.kind];
	const isGame = category === 'game';
	const hasProcess = values.kind !== 'static' && values.kind !== 'php';
	const preview = usePreview('/projects/preview', values, createProjectRequestSchema.safeParse(values).success);
	const create = useCreateProject();
	const navigate = useNavigate();
	const [formError, setFormError] = useState<string | null>(null);
	const missing = missingTool(values.kind, values.domain !== '', suggestion?.installed);

	// The port follows the kind: the next free one in its range (see Firewall → Ports).
	const suggestedPort = suggestion?.ports[category] ?? null;
	useEffect(() => {
		if (suggestedPort !== null) {
			setValue('port', suggestedPort);
		}
		setValue('openFirewall', isGame);
	}, [suggestedPort, isGame, setValue]);

	const onSubmit = form.handleSubmit(async (data) => {
		setFormError(null);
		try {
			const { jobId } = await create.mutateAsync(data);
			void navigate(`/jobs/${jobId}`);
		} catch (error) {
			setFormError(applyServerErrors(error, form.setError));
		}
	});

	function chooseCategory(id: ProjectCategory) {
		setValue('kind', categories.find((item) => item.id === id)!.kind, { shouldValidate: true });
	}

	const aside = (
		<>
			{missing && (
				<div role="alert" className="alert alert-warning alert-soft text-sm">
					<TbAlertTriangle className="size-4" />
					{missing}
				</div>
			)}
			<PreviewList preview={preview.data} isLoading={preview.isFetching} />
			<p className="text-xs text-base-content/50">Кожен проект працює від окремого користувача: якщо його зламають, решта сервера лишиться недоступною.</p>
		</>
	);
	const directory = category === 'web' ? `/var/www/${values.name || 'назва'}` : `/srv/${values.name || 'назва'}`;

	return (
		<FormPage backTo="/projects" backLabel="Проекти" title="Новий проект" submitLabel="Створити проект" onSubmit={(event) => void onSubmit(event)} isSubmitting={isSubmitting} formError={formError} aside={aside}>
			<FormSection title="Тип проекту">
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4">
					{categories.map((item) => (
						<label key={item.id} className={`flex flex-col gap-2 p-4 rounded-box border cursor-pointer ${category === item.id ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
							<span className="flex items-center justify-between">
								<span className={category === item.id ? 'text-primary' : 'text-base-content/70'}>
									<CategoryIcon icon={item.icon} />
								</span>
								<input type="radio" name="category" className="radio radio-xs radio-primary" checked={category === item.id} onChange={() => chooseCategory(item.id)} />
							</span>
							<span className="text-sm font-semibold">{item.title}</span>
							<span className="text-xs text-base-content/50">{item.description}</span>
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title="Основне">
				<FormField label="Назва" hint={`Латиниця, цифри й дефіс. Стане ім'ям користувача, теки (${directory}) та сервісу`} error={errors.name?.message}>
					<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.name ? 'input-error' : ''}`} placeholder={isGame ? 'mc-survival' : 'my-app'} autoComplete="off" {...register('name')} />
				</FormField>
				{category === 'web' && (
					<FormField label="Середовище">
						<select className="select select-sm w-full max-w-sm bg-base-300" {...register('kind')}>
							<option value="node">Node.js (команда запуску, проксі nginx)</option>
							<option value="php">PHP (окремий пул php-fpm)</option>
							<option value="static">Статичний сайт (файли через nginx)</option>
							<option value="custom">Інша програма (Python, Go, бінарник…)</option>
						</select>
					</FormField>
				)}
				{isGame && (
					<FormField label="Гра">
						<select className="select select-sm w-full max-w-sm bg-base-300" {...register('kind')}>
							<option value="minecraft">Minecraft — Paper (остання версія)</option>
							<option value="cs2">Counter-Strike 2 (SteamCMD, ~60 ГБ)</option>
						</select>
					</FormField>
				)}
			</FormSection>

			{!isGame && (
				<FormSection title="Код" description="Можна залишити порожнім і завантажити файли через файловий менеджер">
					<FormField label="Git-репозиторій" hint="https://… клонується одразу; для git@… панель створить ключ, який треба додати в Deploy keys" error={errors.repo?.message}>
						<input type="text" className={`input input-sm w-full bg-base-300 font-mono ${errors.repo ? 'input-error' : ''}`} placeholder="https://github.com/user/repo.git" {...register('repo')} />
					</FormField>
					{values.repo !== '' && (
						<>
							<FormField label="Гілка" error={errors.branch?.message}>
								<input type="text" className="input input-sm w-40 bg-base-300 font-mono" {...register('branch')} />
							</FormField>
							<FormField label="Команда збирання" hint="Виконується від імені проекту після кожного деплою, без shell. Наприклад: npm ci" error={errors.buildCommand?.message}>
								<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="npm ci" {...register('buildCommand')} />
							</FormField>
						</>
					)}
					{(values.kind === 'node' || values.kind === 'custom') && (
						<FormField label="Команда запуску" hint="Як ExecStart у systemd. Порт передається у змінній PORT" error={errors.startCommand?.message}>
							<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.startCommand ? 'input-error' : ''}`} {...register('startCommand')} />
						</FormField>
					)}
					{values.kind === 'docker' && (
						<FormField label="compose.yaml" hint="Порт проекту доступний як ${PORT}. Прив'язуйте до 127.0.0.1, назовні — через домен" error={errors.compose?.message}>
							<textarea className="textarea textarea-sm w-full bg-base-300 font-mono" rows={8} {...register('compose')} />
						</FormField>
					)}
				</FormSection>
			)}

			{isGame && (
				<FormSection title="Сервер гри">
					<FormField label="Назва сервера" hint="Показується в списку серверів гри" error={errors.game?.serverName?.message}>
						<input type="text" className="input input-sm w-full max-w-sm bg-base-300" {...register('game.serverName')} />
					</FormField>
					<FormField label="Максимум гравців" error={errors.game?.maxPlayers?.message}>
						<input type="number" className="input input-sm w-28 bg-base-300" {...register('game.maxPlayers', { valueAsNumber: true })} />
					</FormField>
					<FormField label={values.kind === 'cs2' ? 'Стартова мапа' : 'Назва світу'} error={errors.game?.map?.message}>
						<input type="text" className="input input-sm w-48 bg-base-300 font-mono" placeholder={values.kind === 'cs2' ? 'de_mirage' : 'world'} {...register('game.map')} />
					</FormField>
					{values.kind === 'cs2' && (
						<FormField label="Токен GSLT" hint="Steam Game Server Login Token. Без нього сервер не потрапить у публічний список" error={errors.game?.token?.message}>
							<input type="password" className="input input-sm w-full max-w-sm bg-base-300 font-mono" placeholder="Вставте токен" autoComplete="off" {...register('game.token')} />
						</FormField>
					)}
				</FormSection>
			)}

			{!isGame && (
				<FormSection title="Домен" description="Необов'язково: можна додати пізніше на сторінці «Домени»">
					<FormField label="Домен" error={errors.domain?.message}>
						<input type="text" className={`input input-sm w-full max-w-sm bg-base-300 font-mono ${errors.domain ? 'input-error' : ''}`} placeholder="app.example.com" autoComplete="off" {...register('domain')} />
						{values.domain !== '' && (
							<label className="flex items-center gap-2 text-sm cursor-pointer">
								<input type="checkbox" className="checkbox checkbox-xs" {...register('https')} />
								Випустити SSL-сертифікат Let's Encrypt
							</label>
						)}
					</FormField>
				</FormSection>
			)}

			{hasProcess && (
				<FormSection title="Мережа" description="Порт видається з діапазону, закріпленого за цим типом проектів">
					<FormField label="Порт" error={errors.port?.message}>
						<div className="flex items-center gap-3">
							<input type="number" className={`input input-sm w-28 bg-base-300 font-mono ${errors.port ? 'input-error' : ''}`} {...register('port', { valueAsNumber: true })} />
							{suggestedPort !== null && values.port === suggestedPort && <span className="text-xs text-base-content/50">наступний вільний</span>}
						</div>
					</FormField>
					<FormField label="Файрвол" hint={isGame ? 'Гравці під\'єднуються напряму, тож порт має бути відкритий' : 'Сайтам це не потрібно: їх відкриває nginx через домен'}>
						<label className="flex items-center gap-2 text-sm cursor-pointer">
							<input type="checkbox" className="checkbox checkbox-xs" {...register('openFirewall')} />
							Відкрити порт з інтернету
						</label>
					</FormField>
				</FormSection>
			)}

			{hasProcess && (
				<FormSection title="Ресурси" description="Обмеження через systemd, щоб один проект не забрав увесь сервер">
					<FormField label="Пам'ять">
						<select className="select select-sm w-40 bg-base-300" {...register('memoryMb', { valueAsNumber: true })}>
							<option value="0">Без обмежень</option>
							<option value="1024">1 ГБ</option>
							<option value="2048">2 ГБ</option>
							<option value="4096">4 ГБ</option>
							<option value="8192">8 ГБ</option>
						</select>
					</FormField>
					<FormField label="Процесор">
						<select className="select select-sm w-40 bg-base-300" {...register('cpuPercent', { valueAsNumber: true })}>
							<option value="0">Без обмежень</option>
							<option value="100">1 ядро</option>
							<option value="200">2 ядра</option>
							<option value="400">4 ядра</option>
						</select>
					</FormField>
					<FormField label="Автозапуск" hint="Запускати разом із сервером">
						<input type="checkbox" className="toggle toggle-sm toggle-success" aria-label="Автозапуск" {...register('autostart')} />
					</FormField>
				</FormSection>
			)}
		</FormPage>
	);
}
