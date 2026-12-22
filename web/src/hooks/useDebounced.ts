import { useEffect, useState } from 'react';

// The value as it was `delayMs` ago without changes: for searches that should not run on every key.
export function useDebounced<T>(value: T, delayMs = 400): T {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);
		return () => clearTimeout(timer);
	}, [value, delayMs]);
	return debounced;
}
