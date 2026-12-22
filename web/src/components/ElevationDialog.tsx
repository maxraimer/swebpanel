import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { TbShieldLock } from 'react-icons/tb';
import { ApiError } from '../api/ApiError';
import { elevate, useCurrentUser } from '../api/auth';
import { queryKeys } from '../api/keys';
import TotpInput from './TotpInput';

interface ElevationDialogProps {
	// What is being confirmed; null keeps the dialog closed.
	action: string | null;
	onConfirm: () => void;
	onCancel: () => void;
}

// Asked before privileged actions (step-up authentication): the user enters the current
// TOTP code from their authenticator app, and the server does not ask again for a while.
// Rendered once, by ElevationProvider; the API client opens it on 403 ELEVATION_REQUIRED.
export default function ElevationDialog({ action, onConfirm, onCancel }: ElevationDialogProps) {
	if (action === null) {
		return null;
	}
	// A new key per action resets the entered code and the error every time the dialog opens.
	return <ElevationDialogContent key={action} action={action} onConfirm={onConfirm} onCancel={onCancel} />;
}

function errorText(error: unknown): string {
	if (error instanceof ApiError) {
		// A wrong code comes as 422 VALIDATION_FAILED with the reason in details.code.
		return error.details?.code ?? error.message;
	}
	return error instanceof Error ? error.message : 'Не вдалося перевірити код';
}

function ElevationDialogContent({ action, onConfirm, onCancel }: { action: string; onConfirm: () => void; onCancel: () => void }) {
	const [code, setCode] = useState('');
	const [isComplete, setIsComplete] = useState(false);
	const [isChecking, setIsChecking] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const queryClient = useQueryClient();
	const minutes = useCurrentUser().data?.elevationMinutes ?? 15;
	const hint = minutes === 0 ? 'Код питатимемо перед кожною такою дією.' : `Протягом ${minutes} хвилин повторно питати не будемо.`;

	async function confirm(enteredCode: string) {
		if (isChecking) {
			return;
		}
		setIsChecking(true);
		try {
			await elevate(enteredCode);
			// The sidebar shows how long the confirmation lasts.
			void queryClient.invalidateQueries({ queryKey: queryKeys.me });
			onConfirm();
		} catch (caught) {
			setError(errorText(caught));
			setIsComplete(false);
			setIsChecking(false);
			setAttempt((value) => value + 1);
		}
	}

	function handleChange(value: string, complete: boolean) {
		setCode(value);
		setIsComplete(complete);
	}

	return (
		<div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="elevation-title">
			<div className="modal-box w-auto max-w-md bg-base-200 border border-base-content/10">
				<div className="flex items-start gap-4">
					<div className="grid place-items-center size-10 shrink-0 rounded-field bg-warning/15 text-warning">
						<TbShieldLock className="size-5" />
					</div>
					<div className="min-w-0">
						<h2 id="elevation-title" className="font-semibold">Підтвердіть дію</h2>
						<p className="mt-1 text-sm text-base-content/70">{action}</p>
					</div>
				</div>

				<div className="flex flex-col items-center gap-2 mt-6">
					<span className="text-sm">Код із застосунку-автентифікатора</span>
					<TotpInput key={attempt} autoFocus hasError={error !== null} onChange={handleChange} onComplete={(value) => void confirm(value)} />
					<span className={`text-xs ${error === null ? 'invisible' : 'text-error'}`} aria-live="assertive">{error ?? 'Невірний код'}</span>
				</div>

				<p className="mt-2 text-xs text-center text-base-content/50">{hint}</p>

				<div className="modal-action">
					<button className="btn btn-ghost btn-sm" onClick={onCancel}>Скасувати</button>
					<button className="btn btn-warning btn-sm" disabled={!isComplete || isChecking} onClick={() => void confirm(code)}>
						{isChecking && <span className="loading loading-spinner loading-xs" />}
						Підтвердити
					</button>
				</div>
			</div>
			<button className="modal-backdrop" aria-label="Закрити" onClick={onCancel} />
		</div>
	);
}
