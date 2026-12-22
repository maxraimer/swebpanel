import { useSearchParams } from 'react-router';

// A filter, tab or search kept in the address (?filter=running&q=nginx), so a link or a reload
// opens the same view. The default value is left out of the address.
export function useSearchParam<T extends string>(name: string, fallback: T, allowed?: readonly T[]): [T, (value: T) => void] {
	const [searchParams, setSearchParams] = useSearchParams();
	const raw = searchParams.get(name);
	const value = raw !== null && (allowed === undefined || (allowed as readonly string[]).includes(raw)) ? raw as T : fallback;

	function setValue(next: T) {
		// The address as it is now: React Router hands the updater the parameters of the last render,
		// so two quick changes (a filter click, then typing) would otherwise undo each other.
		const params = new URLSearchParams(window.location.search);
		if (next === fallback || next === '') {
			params.delete(name);
		} else {
			params.set(name, next);
		}
		setSearchParams(params, { replace: true });
	}

	return [value, setValue];
}
