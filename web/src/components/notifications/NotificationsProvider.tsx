import { useCallback, useRef, useState } from 'react';
import { NotificationsContext, type Notification, type NotificationInput } from './context';
import NotificationStack from './NotificationStack';

export default function NotificationsProvider({ children }: { children: React.ReactNode }) {
	const [notifications, setNotifications] = useState<Notification[]>([]);
	const nextId = useRef(1);

	// A queue (oldest first): the oldest notifications are shown, newer ones wait in the pile.
	const notify = useCallback((input: NotificationInput) => {
		const id = nextId.current++;
		setNotifications((current) => [...current, { ...input, id }]);
	}, []);

	const dismiss = useCallback((id: number) => {
		setNotifications((current) => current.filter((notification) => notification.id !== id));
	}, []);

	return (
		<NotificationsContext value={notify}>
			{children}
			<NotificationStack notifications={notifications} onDismiss={dismiss} />
		</NotificationsContext>
	);
}
