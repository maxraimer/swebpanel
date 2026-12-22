import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import QueryProvider from './api/QueryProvider';
import { App } from './App.tsx';
import ElevationProvider from './components/ElevationProvider';
import NotificationsProvider from './components/notifications/NotificationsProvider';
import './index.css';

// Mocked API for development: see VITE_API_MOCKS in web/.env.example.
if (import.meta.env.DEV && import.meta.env.VITE_API_MOCKS === 'true') {
	const { network } = await import('virtual:msw');
	const { handlers, onUnhandledFrame } = await import('./mocks/handlers');

	network.configure({ handlers, onUnhandledFrame });
	await network.enable();
}

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<BrowserRouter>
			<NotificationsProvider>
				<QueryProvider>
					<ElevationProvider>
						<App />
					</ElevationProvider>
				</QueryProvider>
			</NotificationsProvider>
		</BrowserRouter>
	</StrictMode>,
);
