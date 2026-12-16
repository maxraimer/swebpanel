import { createContext, useContext } from 'react';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface NotificationInput {
	type: NotificationType;
	title: string;
	message?: string;
}

export interface Notification extends NotificationInput {
	id: number;
}

export const NotificationsContext = createContext<((notification: NotificationInput) => void) | null>(null);

// Shows a pop-up notification in the top-right corner: notify({ type: 'success', title: 'Збережено' }).
export function useNotify() {
	const notify = useContext(NotificationsContext);
	if (!notify) {
		throw new Error('useNotify must be used inside <NotificationsProvider>');
	}
	return notify;
}
