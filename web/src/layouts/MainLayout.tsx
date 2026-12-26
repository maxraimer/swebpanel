import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useCurrentUser } from '../api/auth';
import Sidebar from '../components/sidebar/Sidebar';
import ErrorState from '../components/states/ErrorState';
import TerminalPage from '../pages/terminal/TerminalPage';

// Every page inside needs a session: without one the API client sends the browser to /login,
// so nothing of the panel is shown before the server has confirmed who is signed in.
export default function MainLayout() {
	const { data: user, isPending, isError, error, refetch } = useCurrentUser();
	const location = useLocation();
	const isTerminal = location.pathname === '/terminal';
	// The terminal lives here, not in its route: shells keep running (and their screens keep
	// their text) while other pages are open. It mounts on the first visit.
	const [hasTerminal, setHasTerminal] = useState(isTerminal);
	if (isTerminal && !hasTerminal) {
		setHasTerminal(true);
	}

	useEffect(() => {
		if (user) {
			document.title = `${user.serverName} · swebpanel`;
		}
	}, [user]);

	if (isPending) {
		return (
			<div className="grid place-items-center w-screen h-screen bg-base-300">
				<span className="loading loading-spinner loading-lg text-base-content/40" aria-label="Завантаження" />
			</div>
		);
	}
	if (isError) {
		return (
			<div className="w-screen h-screen bg-base-300">
				<ErrorState title="Не вдалося зв'язатися з панеллю" message={error.message} onRetry={() => void refetch()} />
			</div>
		);
	}

	return (
		<div className="flex h-screen overflow-hidden bg-base-300">
			<Sidebar />
			<main className="flex-1 min-w-0 p-4 overflow-y-auto">
				{hasTerminal && (
					<div className={isTerminal ? 'contents' : 'hidden'}>
						<TerminalPage isVisible={isTerminal} />
					</div>
				)}
				<Outlet />
			</main>
		</div>
	);
}
