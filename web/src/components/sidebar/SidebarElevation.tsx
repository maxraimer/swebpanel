import { TbLock, TbLockOpen } from 'react-icons/tb';

// Shows that privileged actions are currently confirmed (step-up window is open) and lets
// the user end it early. Static for now: the timer is mock data.
export default function SidebarElevation({ isCollapsed }: { isCollapsed: boolean }) {
	if (isCollapsed) {
		return (
			<button className="btn btn-ghost btn-sm btn-square text-success" aria-label="Дії підтверджено ще 12:41. Завершити" title="Дії підтверджено ще 12:41. Натисніть, щоб завершити">
				<TbLockOpen className="size-4" />
			</button>
		);
	}

	return (
		<div className="flex flex-1 min-w-0 items-center gap-2 px-2 py-1 h-8 rounded-field bg-success/10 text-success text-xs">
			<TbLockOpen className="size-4 shrink-0" />
			<span className="flex-1 min-w-0 truncate">
				{'Підтверджено ще '}
				<span className="tabular-nums">12:41</span>
			</span>
			<button className="btn btn-ghost btn-xs btn-square text-success" aria-label="Завершити підтверджений режим" title="Завершити зараз">
				<TbLock className="size-3.5" />
			</button>
		</div>
	);
}
