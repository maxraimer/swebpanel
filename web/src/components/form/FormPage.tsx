import { TbArrowLeft } from 'react-icons/tb';
import { Link } from 'react-router';
import { requestElevation } from '../../api/elevation';
import { useNotify } from '../notifications/context';

interface FormPageProps {
	backTo: string;
	backLabel: string;
	title: string;
	submitLabel: string;
	// What the TOTP confirmation dialog says will happen when the form is submitted.
	confirmAction: string;
	aside?: React.ReactNode;
	children: React.ReactNode;
}

// Shared frame for the ".../new" pages: back link, scrollable form, optional preview column
// and a footer with the actions. Everything created here changes the server with root rights,
// so the server asks for a TOTP code.
export default function FormPage({ backTo, backLabel, title, submitLabel, confirmAction, aside, children }: FormPageProps) {
	const notify = useNotify();

	// Design-only until the forms send data (roadmap, stage 4.2): asks for the code directly.
	// Then the request itself gets 403 ELEVATION_REQUIRED and the API client opens the dialog.
	function handleSubmit() {
		void requestElevation(confirmAction).then((isConfirmed) => {
			if (isConfirmed) {
				notify({ type: 'success', title: 'Виконано', message: confirmAction });
			}
		});
	}

	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<header className="flex items-center gap-3 p-2 bg-base-200/60">
					<Link to={backTo} className="btn btn-neutral btn-sm btn-square" aria-label={`Назад: ${backLabel}`} title={`Назад: ${backLabel}`}>
						<TbArrowLeft className="size-4" />
					</Link>
					<div className="min-w-0 leading-tight">
						<Link to={backTo} className="text-xs text-base-content/50 hover:text-primary">{backLabel}</Link>
						<h1 className="text-sm font-semibold">{title}</h1>
					</div>
				</header>

				<div className="flex flex-1 min-h-0">
					<div className="flex-1 min-w-0 overflow-auto p-6">
						<div className="flex flex-col gap-4 max-w-3xl">{children}</div>
					</div>
					{aside && <aside className="hidden xl:flex flex-col gap-4 w-96 shrink-0 p-4 border-l border-base-content/10 overflow-auto">{aside}</aside>}
				</div>

				<footer className="flex items-center justify-end gap-2 px-4 py-2 border-t border-base-content/10">
					<span className="mr-auto text-xs text-base-content/50">Зміна виконується з правами root і потребує коду 2FA</span>
					<Link to={backTo} className="btn btn-ghost btn-sm">Скасувати</Link>
					<button className="btn btn-primary btn-sm" onClick={handleSubmit}>{submitLabel}</button>
				</footer>
			</div>
		</div>
	);
}
