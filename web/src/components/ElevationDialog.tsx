import { TbShieldLock } from 'react-icons/tb';
import { useNotify } from './notifications/context';

// Asked before privileged actions (step-up authentication): the user enters the current
// TOTP code from their authenticator app. After that the panel does not ask again for the
// configured period. Design-only for now: nothing is verified yet.
export default function ElevationDialog({ action, onClose }: { action: string | null; onClose: () => void }) {
	const notify = useNotify();

	if (action === null) {
		return null;
	}

	// Mock: there is no backend yet, so confirming just reports success.
	function confirm() {
		notify({ type: 'success', title: 'Виконано', message: action ?? undefined });
		onClose();
	}

	return (
		<div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="elevation-title">
			<div className="modal-box max-w-sm bg-base-200 border border-base-content/10">
				<div className="flex items-start gap-4">
					<div className="grid place-items-center size-10 shrink-0 rounded-field bg-warning/15 text-warning">
						<TbShieldLock className="size-5" />
					</div>
					<div className="min-w-0">
						<h2 id="elevation-title" className="font-semibold">Підтвердіть дію</h2>
						<p className="mt-1 text-sm text-base-content/70">{action}</p>
					</div>
				</div>

				<label className="flex flex-col gap-1 mt-5 text-sm">
					Код із застосунку-автентифікатора
					<input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" className="input w-full bg-base-300 font-mono text-center text-lg tracking-[0.5em]" autoFocus />
				</label>
				<p className="mt-2 text-xs text-base-content/50">Протягом 15 хвилин повторно питати не будемо. Немає доступу до телефону — використайте резервний код.</p>

				<div className="modal-action">
					<button className="btn btn-ghost btn-sm" onClick={onClose}>Скасувати</button>
					<button className="btn btn-warning btn-sm" onClick={confirm}>Підтвердити</button>
				</div>
			</div>
			<button className="modal-backdrop" aria-label="Закрити" onClick={onClose} />
		</div>
	);
}
