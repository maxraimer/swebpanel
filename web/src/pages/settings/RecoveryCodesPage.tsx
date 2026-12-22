import { useMutation, useQueryClient } from '@tanstack/react-query';
import { TbArrowLeft } from 'react-icons/tb';
import { Link } from 'react-router';
import { regenerateRecoveryCodes } from '../../api/auth';
import { queryKeys } from '../../api/keys';
import { RecoveryCodes } from '../AuthPage';

// A new set is made only on the button (after the TOTP check): the old codes stop working at once.
export default function RecoveryCodesPage() {
	const queryClient = useQueryClient();
	const create = useMutation({
		mutationFn: regenerateRecoveryCodes,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.settings }),
	});
	const codes = create.data?.recoveryCodes ?? null;

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<header className="flex items-center gap-3 p-2 bg-base-200/60">
					<Link to="/settings" className="btn btn-neutral btn-sm btn-square" aria-label="Назад: Налаштування" title="Назад: Налаштування">
						<TbArrowLeft className="size-4" />
					</Link>
					<div className="min-w-0 leading-tight">
						<Link to="/settings" className="text-xs text-base-content/50 hover:text-primary">Налаштування</Link>
						<h1 className="text-sm font-semibold">Нові резервні коди</h1>
					</div>
				</header>
				<div className="flex-1 min-h-0 overflow-auto p-6">
					<div className="flex flex-col gap-4 max-w-xl">
						{codes === null && (
							<>
								<p className="text-sm text-base-content/70">Кожен резервний код замінює код із телефону один раз. Нові коди скасують усі попередні, навіть невикористані.</p>
								<button className="btn btn-primary btn-sm self-start" disabled={create.isPending} onClick={() => create.mutate()}>
									{create.isPending && <span className="loading loading-spinner loading-xs" />}
									Створити нові коди
								</button>
							</>
						)}
						{codes && (
							<>
								<div role="alert" className="alert alert-warning alert-soft text-sm">Попередні резервні коди більше не діють. Збережіть ці зараз: їх показують лише раз.</div>
								<RecoveryCodes codes={codes} />
								<Link to="/settings" className="btn btn-primary btn-sm self-start">Я зберіг коди</Link>
							</>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
