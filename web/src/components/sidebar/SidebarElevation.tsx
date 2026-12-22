import { useEffect, useState } from 'react';
import { TbLock, TbLockOpen } from 'react-icons/tb';
import { useCurrentUser, useDropElevation } from '../../api/auth';

function formatLeft(ms: number): string {
	const seconds = Math.max(0, Math.ceil(ms / 1000));
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// While privileged actions are confirmed (step-up window), shows how long is left and lets
// the user end it early. Hidden when nothing is confirmed.
export default function SidebarElevation({ isCollapsed }: { isCollapsed: boolean }) {
	const { data: user } = useCurrentUser();
	const drop = useDropElevation();
	const [now, setNow] = useState(() => Date.now());
	const until = user?.elevatedUntil ? new Date(user.elevatedUntil).getTime() : 0;
	const isActive = until > now;

	useEffect(() => {
		if (until <= Date.now()) {
			return;
		}
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [until]);

	if (!isActive) {
		return null;
	}

	const left = formatLeft(until - now);
	const label = `Дії підтверджено ще ${left}. Натисніть, щоб завершити`;

	if (isCollapsed) {
		return (
			<button className="btn btn-ghost btn-sm btn-square text-success" aria-label={label} title={label} disabled={drop.isPending} onClick={() => drop.mutate()}>
				<TbLockOpen className="size-4" />
			</button>
		);
	}

	return (
		<div className="flex flex-1 min-w-0 items-center gap-2 px-2 py-1 h-8 rounded-field bg-success/10 text-success text-xs">
			<TbLockOpen className="size-4 shrink-0" />
			<span className="flex-1 min-w-0 truncate">
				{'Підтверджено ще '}
				<span className="tabular-nums">{left}</span>
			</span>
			<button className="btn btn-ghost btn-xs btn-square text-success" aria-label="Завершити підтверджений режим" title="Завершити зараз" disabled={drop.isPending} onClick={() => drop.mutate()}>
				<TbLock className="size-3.5" />
			</button>
		</div>
	);
}
