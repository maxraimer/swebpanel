import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App.tsx';
import NotificationsProvider from './components/notifications/NotificationsProvider';
import './index.css';

createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<BrowserRouter>
			<NotificationsProvider>
				<App />
			</NotificationsProvider>
		</BrowserRouter>
	</StrictMode>,
);
