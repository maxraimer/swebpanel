import { useState } from 'react';
import { TbPlus, TbServerCog, TbShieldLock } from 'react-icons/tb';
import { Link } from 'react-router';
import { requestElevation } from '../api/elevation';
import { useNotify, type NotificationType } from '../components/notifications/context';
import EmptyState from '../components/states/EmptyState';
import ErrorState from '../components/states/ErrorState';
import SkeletonCards from '../components/states/SkeletonCards';
import SkeletonRows from '../components/states/SkeletonRows';
import TotpInput from '../components/TotpInput';

// Service page (not in the sidebar): every shared UI state and component in one place,
// to check how they look and to copy usage from. Open it at /ui-kit.
type ListState = 'loading' | 'empty' | 'error';

const listStates: { id: ListState; title: string }[] = [
	{ id: 'loading', title: 'Завантаження' },
	{ id: 'empty', title: 'Порожньо' },
	{ id: 'error', title: 'Помилка' },
];

const notificationExamples: { type: NotificationType; title: string; message: string; button: string }[] = [
	{ type: 'success', title: 'Сервіс nginx перезапущено', message: 'Конфігурація застосована без помилок', button: 'btn-success' },
	{ type: 'info', title: 'Розпочато резервне копіювання', message: 'Інкрементна копія → S3', button: 'btn-info' },
	{ type: 'warning', title: 'Диск заповнений на 77%', message: '/dev/sda1 · вільно 19 ГБ', button: 'btn-warning' },
	{ type: 'error', title: 'Не вдалося застосувати правило', message: 'ufw: ERROR: Bad port', button: 'btn-error' },
];

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<div>
				<h2 className="text-sm font-semibold">{title}</h2>
				<p className="text-xs text-base-content/50">{description}</p>
			</div>
			{children}
		</section>
	);
}

function ListPreview({ state }: { state: ListState }) {
	if (state === 'empty') {
		const action = (
			<Link to="/projects/new" className="btn btn-primary btn-sm">
				<TbPlus className="size-4" />
				Створити проект
			</Link>
		);
		return <EmptyState icon={TbServerCog} title="Ще немає сервісів" description="Сервіси з'являться тут, щойно ви створите проект або встановите програму, що працює у фоні." action={action} />;
	}
	if (state === 'error') {
		return <ErrorState message="GET /api/services → 502 Bad Gateway" onRetry={() => undefined} />;
	}
	return (
		<table className="table table-sm">
			<thead>
				<tr className="text-base-content/50">
					<th>Сервіс</th>
					<th>Стан</th>
					<th>Автозапуск</th>
					<th>Працює</th>
					<th className="text-right">CPU</th>
					<th className="text-right">Пам'ять</th>
				</tr>
			</thead>
			<tbody>
				<SkeletonRows columns={6} rows={5} />
			</tbody>
		</table>
	);
}

export default function UiKitPage() {
	const notify = useNotify();
	const [listState, setListState] = useState<ListState>('loading');

	function openElevationDialog() {
		const action = 'Перезапустити сервіс nginx';
		void requestElevation(action).then((isConfirmed) => {
			if (isConfirmed) {
				notify({ type: 'success', title: 'Виконано', message: action });
			}
		});
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box min-h-full border p-6 flex flex-col gap-8">
			<header>
				<h1 className="text-lg font-semibold">UI-кіт</h1>
				<p className="text-sm text-base-content/50">Спільні стани й компоненти панелі. Службова сторінка, у меню її немає.</p>
			</header>

			<Section title="Стани списку" description="components/states: SkeletonRows (усередині tbody), EmptyState, ErrorState">
				<div className="join self-start">
					{listStates.map((state) => (
						<button key={state.id} className={`btn btn-sm join-item ${listState === state.id ? 'btn-primary' : 'btn-neutral'}`} aria-pressed={listState === state.id} onClick={() => setListState(state.id)}>
							{state.title}
						</button>
					))}
				</div>
				<div className="rounded-box border border-base-content/10 bg-base-300 overflow-hidden min-h-72">
					<ListPreview state={listState} />
				</div>
			</Section>

			<Section title="Завантаження карток" description="components/states/SkeletonCards: для сітки проектів і віджетів дашборда">
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
					<SkeletonCards count={3} />
				</div>
			</Section>

			<Section title="Код 2FA" description="components/TotpInput: 6 полів, автоперехід уперед, Backspace у порожньому полі повертає назад, стрілки, вставка всього коду">
				<div className="flex flex-wrap items-start gap-10">
					<div className="flex flex-col gap-2">
						<span className="text-xs text-base-content/50">Звичайний</span>
						<TotpInput onComplete={(code) => notify({ type: 'info', title: 'Код введено', message: code })} />
					</div>
					<div className="flex flex-col gap-2">
						<span className="text-xs text-base-content/50">Невірний код</span>
						<TotpInput hasError />
					</div>
					<div className="flex flex-col gap-2">
						<span className="text-xs text-base-content/50">Вікно підтвердження (з імітацією API код 000000 невірний)</span>
						<button className="btn btn-warning btn-sm self-start" onClick={openElevationDialog}>
							<TbShieldLock className="size-4" />
							Відкрити вікно
						</button>
					</div>
				</div>
			</Section>

			<Section title="Сповіщення" description="components/notifications: useNotify()({ type, title, message })">
				<div className="flex flex-wrap gap-2">
					{notificationExamples.map((example) => (
						<button key={example.type} className={`btn btn-sm btn-soft ${example.button}`} onClick={() => notify(example)}>{example.type}</button>
					))}
				</div>
			</Section>
		</div>
	);
}
