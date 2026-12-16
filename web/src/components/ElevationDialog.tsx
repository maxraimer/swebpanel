import { useState } from 'react';
import { TbShieldLock } from 'react-icons/tb';
import { useNotify } from './notifications/context';
import TotpInput from './TotpInput';

interface ElevationDialogProps {
	action: string | null;
	onClose: () => void;
}

// Asked before privileged actions (step-up authentication): the user enters the current
// TOTP code from their authenticator app. After that the panel does not ask again for the
// configured period. Design-only for now: nothing is verified yet.
export default function ElevationDialog({ action, onClose }: ElevationDialogProps) {
	if (action === null) {
		return null;
	}
	// A new key per action resets the entered code and the error every time the dialog opens.
	return <ElevationDialogContent key={action} action={action} onClose={onClose} />;
}

function ElevationDialogContent({ action, onClose }: { action: string; onClose: () => void }) {
	const notify = useNotify();
	const [code, setCode] = useState('');
	const [isComplete, setIsComplete] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [hasError, setHasError] = useState(false);

	// Mock: there is no backend yet. "000000" plays the wrong-code case, any other code succeeds.
	function confirm(enteredCode: string) {
		if (enteredCode === '000000') {
			setHasError(true);
			setIsComplete(false);
			setAttempt((value) => value + 1);
			return;
		}
		notify({ type: 'success', title: 'Виконано', message: action });
		onClose();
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
					<TotpInput key={attempt} autoFocus hasError={hasError} onChange={handleChange} onComplete={confirm} />
					<span className={`text-xs ${hasError ? 'text-error' : 'invisible'}`} aria-live="assertive">Невірний код. Спробуйте ще раз</span>
				</div>

				<p className="mt-2 text-xs text-center text-base-content/50">Протягом 15 хвилин повторно питати не будемо. Немає доступу до телефону — використайте резервний код.</p>

				<div className="modal-action">
					<button className="btn btn-ghost btn-sm" onClick={onClose}>Скасувати</button>
					<button className="btn btn-warning btn-sm" disabled={!isComplete} onClick={() => confirm(code)}>Підтвердити</button>
				</div>
			</div>
			<button className="modal-backdrop" aria-label="Закрити" onClick={onClose} />
		</div>
	);
}
