import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App.tsx';
import NotificationsProvider from './components/notifications/NotificationsProvider';
import './index.css';

const queryClient = new QueryClient();

// Mocked API for development: see VITE_API_MOCKS in web/.env.example.
if (import.meta.env.DEV && import.meta.env.VITE_API_MOCKS === 'true') {
	const { network } = await import('virtual:msw');
	const { handlers } = await import('./mocks/handlers');

	network.configure({ handlers });
	await network.enable();
}

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<BrowserRouter>
			<NotificationsProvider>
				<QueryClientProvider client={queryClient}>
					<App />
				</QueryClientProvider>
			</NotificationsProvider>
		</BrowserRouter>
	</StrictMode>,
);
