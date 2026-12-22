import type { Preview } from 'swebpanel-shared';
import PreviewCard from './PreviewCard';

// The server's preview of a form: one card per step (commands, config files).
export default function PreviewList({ preview, isLoading }: { preview: Preview | undefined; isLoading: boolean }) {
	if (!preview) {
		return isLoading ? <div className="skeleton h-32 w-full" /> : <p className="text-xs text-base-content/50">Заповніть форму, щоб побачити, що буде виконано.</p>;
	}
	return (
		<div className={`flex flex-col gap-4 ${isLoading ? 'opacity-60' : ''}`}>
			{preview.map((step) => <PreviewCard key={step.title} title={step.title} code={step.code} />)}
		</div>
	);
}
