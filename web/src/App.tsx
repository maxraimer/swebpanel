import { Route, Routes } from 'react-router';
import MainLayout from './layouts/MainLayout';
import NotFoundPage from './pages/NotFoundPage';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';
import DomainsPage from './pages/DomainsPage';
import DatabasesPage from './pages/DatabasesPage';
import WebServersPage from './pages/WebServersPage';
import ServicesPage from './pages/ServicesPage';
import TerminalPage from './pages/TerminalPage';
import FileManagerPage from './pages/FileManagerPage';
import LogsPage from './pages/LogsPage';
import FirewallPage from './pages/FirewallPage';
import SshKeysPage from './pages/SshKeysPage';
import BackupsPage from './pages/BackupsPage';
import SettingsPage from './pages/SettingsPage';
import UsersPage from './pages/UsersPage';

export function App() {
	return (
		<Routes>
			<Route element={<MainLayout />}>
				<Route path="/" element={<DashboardPage />} />
				<Route path="/projects" element={<ProjectsPage />} />
				<Route path="/domains" element={<DomainsPage />} />
				<Route path="/dbs" element={<DatabasesPage />} />
				<Route path="/web-servers" element={<WebServersPage />} />
				<Route path="/services" element={<ServicesPage />} />
				<Route path="/terminal" element={<TerminalPage />} />
				<Route path="/file-manager" element={<FileManagerPage />} />
				<Route path="/logs" element={<LogsPage />} />
				<Route path="/firewall" element={<FirewallPage />} />
				<Route path="/ssh-keys" element={<SshKeysPage />} />
				<Route path="/backups" element={<BackupsPage />} />
				<Route path="/settings" element={<SettingsPage />} />
				<Route path="/users" element={<UsersPage />} />
			</Route>
			<Route path="*" element={<NotFoundPage />} />
			<Route path="/login" element={<AuthPage />} />
		</Routes>
	);
}
