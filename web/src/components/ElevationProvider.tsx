import { useEffect, useState } from 'react';
import { setElevationHandler } from '../api/elevation';
import ElevationDialog from './ElevationDialog';

interface PendingElevation {
	action: string;
	finish: (isConfirmed: boolean) => void;
}

// Owns the app's only TOTP dialog. The API client opens it through requestElevation()
// (on 403 ELEVATION_REQUIRED) and repeats the request once the code is confirmed.
export default function ElevationProvider({ children }: { children: React.ReactNode }) {
	const [pending, setPending] = useState<PendingElevation | null>(null);

	useEffect(() => {
		setElevationHandler((action) => new Promise<boolean>((resolve) => {
			setPending({ action, finish: resolve });
		}));
		return () => setElevationHandler(null);
	}, []);

	function finish(isConfirmed: boolean) {
		pending?.finish(isConfirmed);
		setPending(null);
	}

	return (
		<>
			{children}
			<ElevationDialog action={pending?.action ?? null} onConfirm={() => finish(true)} onCancel={() => finish(false)} />
		</>
	);
}
