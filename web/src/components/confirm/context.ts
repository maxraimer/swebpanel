import { createContext, useContext } from 'react';

export interface ConfirmOptions {
	title: string;
	message: string;
	// The user types this to confirm (the name of what is deleted); omit for a plain yes/no.
	typeToConfirm?: string;
	confirmLabel?: string;
}

export const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

// Asks before destructive actions: `if (await confirm({ title, message, typeToConfirm: name })) …`.
export function useConfirm() {
	const confirm = useContext(ConfirmContext);
	if (!confirm) {
		throw new Error('useConfirm must be used inside <ConfirmProvider>');
	}
	return confirm;
}
