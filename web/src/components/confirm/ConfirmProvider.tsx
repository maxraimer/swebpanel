import { useCallback, useState } from 'react';
import { TbAlertTriangle } from 'react-icons/tb';
import { ConfirmContext } from './context';
import type { ConfirmOptions } from './context';

interface Pending extends ConfirmOptions {
	finish: (isConfirmed: boolean) => void;
}

function ConfirmDialog({ pending, onClose }: { pending: Pending; onClose: (isConfirmed: boolean) => void }) {
	const [typed, setTyped] = useState('');
	const isReady = pending.typeToConfirm === undefined || typed.trim() === pending.typeToConfirm;

	function submit(event: React.FormEvent) {
		event.preventDefault();
		if (isReady) {
			onClose(true);
		}
	}

	return (
		<div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
			<form className="modal-box max-w-md bg-base-200 border border-base-content/10" onSubmit={submit}>
				<div className="flex items-start gap-4">
					<div className="grid place-items-center size-10 shrink-0 rounded-field bg-error/15 text-error">
						<TbAlertTriangle className="size-5" />
					</div>
					<div className="min-w-0">
						<h2 id="confirm-title" className="font-semibold">{pending.title}</h2>
						<p className="mt-1 text-sm text-base-content/70">{pending.message}</p>
					</div>
				</div>
				{pending.typeToConfirm !== undefined && (
					<label className="flex flex-col gap-2 mt-4 text-sm">
						<span>
							{'Щоб підтвердити, введіть '}
							<span className="font-mono font-semibold select-all">{pending.typeToConfirm}</span>
						</span>
						<input type="text" className="input input-sm w-full bg-base-300 font-mono" autoFocus autoComplete="off" spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value)} />
					</label>
				)}
				<div className="modal-action">
					<button type="button" className="btn btn-ghost btn-sm" onClick={() => onClose(false)}>Скасувати</button>
					<button type="submit" className="btn btn-error btn-sm" disabled={!isReady} autoFocus={pending.typeToConfirm === undefined}>{pending.confirmLabel ?? 'Видалити'}</button>
				</div>
			</form>
			<button className="modal-backdrop" aria-label="Закрити" onClick={() => onClose(false)} />
		</div>
	);
}

// The confirmation before destructive actions (deleting, removing access). For things that
// can't be undone the user types the object's name, so a misclick can't delete the wrong thing.
export default function ConfirmProvider({ children }: { children: React.ReactNode }) {
	const [pending, setPending] = useState<Pending | null>(null);

	const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
		setPending({ ...options, finish: resolve });
	}), []);

	function close(isConfirmed: boolean) {
		pending?.finish(isConfirmed);
		setPending(null);
	}

	return (
		<ConfirmContext value={confirm}>
			{children}
			{pending && <ConfirmDialog pending={pending} onClose={close} />}
		</ConfirmContext>
	);
}
