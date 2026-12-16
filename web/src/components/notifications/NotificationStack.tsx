import { useEffect, useState } from 'react';
import type { IconType } from 'react-icons';
import { TbAlertTriangle, TbCircleCheck, TbCircleX, TbInfoCircle, TbX } from 'react-icons/tb';
import type { Notification, NotificationType } from './context';

const maxVisible = 3;
const maxLayers = 2;
const durationMs = 5000;

const typeView: Record<NotificationType, { alert: string; icon: IconType }> = {
	success: { alert: 'alert-success', icon: TbCircleCheck },
	error: { alert: 'alert-error', icon: TbCircleX },
	warning: { alert: 'alert-warning', icon: TbAlertTriangle },
	info: { alert: 'alert-info', icon: TbInfoCircle },
};

function NotificationCard({ notification, onDismiss }: { notification: Notification; onDismiss: (id: number) => void }) {
	const [isHovered, setIsHovered] = useState(false);
	const view = typeView[notification.type];
	const Icon = view.icon;

	// The timer starts only when the card becomes visible (cards in the pile are not mounted)
	// and restarts after the pointer leaves, so a notification is never closed while read.
	useEffect(() => {
		if (isHovered) {
			return;
		}
		const timer = setTimeout(() => onDismiss(notification.id), durationMs);
		return () => clearTimeout(timer);
	}, [isHovered, notification.id, onDismiss]);

	return (
		<div className="rounded-box bg-base-200 shadow-lg animate-[notification-in_250ms_ease-out]" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
			<div role={notification.type === 'error' ? 'alert' : 'status'} className={`alert alert-soft ${view.alert} gap-3 px-3 py-2.5 text-sm`}>
				<Icon className="size-5 shrink-0" />
				<div className="min-w-0">
					<div className="font-semibold leading-snug">{notification.title}</div>
					{notification.message && <div className="mt-0.5 text-xs opacity-80 break-words">{notification.message}</div>}
				</div>
				<button className="btn btn-ghost btn-xs btn-square -mr-1" aria-label="Закрити сповіщення" onClick={() => onDismiss(notification.id)}>
					<TbX className="size-3.5" />
				</button>
			</div>
		</div>
	);
}

// Empty cards peeking out above the top notification: each one higher, smaller and dimmer,
// so the pile reads as notifications waiting their turn behind each other.
function PileLayers({ count }: { count: number }) {
	const layers = Array.from({ length: Math.min(count, maxLayers) }, (_, index) => index + 1);

	return (
		<>
			{layers.map((depth) => (
				<div key={depth} aria-hidden="true" className="absolute inset-0 rounded-box border border-base-content/20 bg-base-100 shadow-lg origin-top transition-all duration-300" style={{ transform: `translateY(${-depth * 7}px) scale(${1 - depth * 0.05})`, opacity: 1 - depth * 0.25, zIndex: -depth }} />
			))}
			<span className="absolute -top-3 right-4 z-10 badge badge-neutral badge-xs tabular-nums">
				{'+'}
				{count}
			</span>
		</>
	);
}

// Notifications flow top to bottom like a conveyor: the oldest one is at the bottom and
// leaves first, newer ones come out of the pile at the top and push the others down.
export default function NotificationStack({ notifications, onDismiss }: { notifications: Notification[]; onDismiss: (id: number) => void }) {
	const visible = notifications.slice(0, maxVisible).reverse();
	const waitingCount = notifications.length - maxVisible;

	return (
		<section className={`fixed top-4 right-4 z-[60] flex flex-col gap-2 w-80 pointer-events-none ${waitingCount > 0 ? 'pt-4' : ''}`} aria-label="Сповіщення" aria-live="polite">
			{visible.map((notification, index) => (
				<div key={notification.id} className="relative isolate pointer-events-auto">
					{index === 0 && waitingCount > 0 && <PileLayers count={waitingCount} />}
					<NotificationCard notification={notification} onDismiss={onDismiss} />
				</div>
			))}
		</section>
	);
}
