import { TbAlertTriangle, TbLock, TbRefresh } from 'react-icons/tb';
import { ApiError } from '../../api/ApiError';

interface ErrorStateProps {
	title?: string;
	// What the query failed with: its message is shown smaller under the title.
	error?: unknown;
	// A message of its own, when there is no error object (the UI kit).
	message?: string;
	onRetry?: () => void;
}

// Shown instead of a list when loading it failed. A panel that doesn't run as root (a development
// run) gets its own explanation: trying again would not help.
export default function ErrorState({ title = 'Не вдалося завантажити дані', error, message, onRetry }: ErrorStateProps) {
	if (error instanceof ApiError && error.code === 'ROOT_REQUIRED') {
		return (
			<div role="alert" className="flex flex-col items-center justify-center gap-3 h-full min-h-64 p-8 text-center">
				<div className="grid place-items-center size-14 rounded-full bg-warning/10 text-warning">
					<TbLock className="size-7" />
				</div>
				<div className="max-w-md">
					<h2 className="font-semibold">Потрібні права root</h2>
					<p className="mt-1 text-sm text-base-content/70">Цей розділ працює із системними налаштуваннями, тому панель має бути запущена від root (так її запускає сервіс swebpanel після встановлення). Зараз вона працює від звичайного користувача, як це буває в режимі розробки.</p>
					<p className="mt-2 font-mono text-xs text-base-content/50 break-words">{error.message}</p>
				</div>
			</div>
		);
	}
	const detail = message ?? (error instanceof Error ? error.message : undefined);
	return (
		<div role="alert" className="flex flex-col items-center justify-center gap-3 h-full min-h-64 p-8 text-center">
			<div className="grid place-items-center size-14 rounded-full bg-error/10 text-error">
				<TbAlertTriangle className="size-7" />
			</div>
			<div>
				<h2 className="font-semibold">{title}</h2>
				{detail && <p className="mt-1 max-w-md font-mono text-xs text-base-content/50 break-words">{detail}</p>}
			</div>
			{onRetry && (
				<button className="btn btn-neutral btn-sm" onClick={onRetry}>
					<TbRefresh className="size-4" />
					Спробувати ще раз
				</button>
			)}
		</div>
	);
}
