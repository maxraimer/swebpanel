import { TbAlertTriangle, TbRefresh } from 'react-icons/tb';

interface ErrorStateProps {
	title?: string;
	// Technical detail from the server, shown smaller under the title.
	message?: string;
	onRetry?: () => void;
}

// Shown instead of a list when loading it failed.
export default function ErrorState({ title = 'Не вдалося завантажити дані', message, onRetry }: ErrorStateProps) {
	return (
		<div role="alert" className="flex flex-col items-center justify-center gap-3 h-full min-h-64 p-8 text-center">
			<div className="grid place-items-center size-14 rounded-full bg-error/10 text-error">
				<TbAlertTriangle className="size-7" />
			</div>
			<div>
				<h2 className="font-semibold">{title}</h2>
				{message && <p className="mt-1 max-w-md font-mono text-xs text-base-content/50 break-words">{message}</p>}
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
