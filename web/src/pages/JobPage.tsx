import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { TbArrowLeft, TbCheck, TbCircleDashed, TbPlayerSkipForward, TbX } from 'react-icons/tb';
import { Link, useParams } from 'react-router';
import type { JobStepState } from 'swebpanel-shared';
import { useJob } from '../api/jobs';
import ErrorState from '../components/states/ErrorState';
import { formatDateTime } from '../utils/format';

const stepIcon: Record<JobStepState, React.ReactNode> = {
	pending: <TbCircleDashed className="size-4 text-base-content/30" />,
	running: <span className="loading loading-spinner loading-xs text-primary" />,
	done: <TbCheck className="size-4 text-success" />,
	failed: <TbX className="size-4 text-error" />,
	skipped: <TbPlayerSkipForward className="size-4 text-base-content/30" />,
};

// Progress of a long action (creating a project, a domain, a deploy): the steps as the server runs them.
export default function JobPage() {
	const { id = '' } = useParams();
	const { data: job, isError, error } = useJob(id);
	const queryClient = useQueryClient();
	const isFinished = job !== undefined && job.state !== 'running';

	// What the job changed is out of date in every list.
	useEffect(() => {
		if (isFinished) {
			void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'job' });
		}
	}, [isFinished, queryClient]);

	const back = job?.link ?? '/';

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<header className="flex items-center gap-3 p-2 bg-base-200/60">
					<Link to={back} className="btn btn-neutral btn-sm btn-square" aria-label="Назад" title="Назад">
						<TbArrowLeft className="size-4" />
					</Link>
					<div className="min-w-0 leading-tight">
						<div className="text-xs text-base-content/50">{job ? `Розпочато ${formatDateTime(job.startedAt)}` : 'Задача'}</div>
						<h1 className="text-sm font-semibold">{job?.title ?? '…'}</h1>
					</div>
					{job && (
						<span className={`badge badge-soft ml-auto ${job.state === 'done' ? 'badge-success' : job.state === 'failed' ? 'badge-error' : 'badge-info'}`}>
							{job.state === 'done' ? 'Готово' : job.state === 'failed' ? 'Не вдалося' : 'Виконується'}
						</span>
					)}
				</header>

				<div className="flex-1 min-h-0 overflow-auto p-6">
					{isError && <ErrorState message={error.message} />}
					{job && (
						<ol className="flex flex-col gap-3 max-w-3xl">
							{job.steps.map((step, index) => (
								<li key={index} className="flex gap-3">
									<span className="mt-0.5">{stepIcon[step.state]}</span>
									<div className="flex-1 min-w-0">
										<div className={`text-sm ${step.state === 'pending' || step.state === 'skipped' ? 'text-base-content/40' : ''}`}>{step.title}</div>
										{step.output && <pre className={`mt-1 p-2 rounded-field bg-base-200 text-xs whitespace-pre-wrap break-all ${step.state === 'failed' ? 'text-error' : 'text-base-content/70'}`}>{step.output}</pre>}
									</div>
								</li>
							))}
						</ol>
					)}
					{job?.state === 'failed' && <p className="mt-6 text-sm text-base-content/60">Створене до помилки прибрано, наскільки це можливо. Виправте причину й повторіть.</p>}
				</div>

				<footer className="flex items-center justify-end gap-2 px-4 py-2 border-t border-base-content/10">
					<Link to={back} className={`btn btn-sm ${isFinished ? 'btn-primary' : 'btn-ghost'}`}>{isFinished ? 'Готово' : 'Продовжиться у фоні — повернутись'}</Link>
				</footer>
			</div>
		</div>
	);
}
