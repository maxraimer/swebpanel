import { Route, Routes } from 'react-router';
import MainLayout from './layouts/MainLayout';
import NotFoundPage from './pages/NotFoundPage';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/projects/ProjectsPage';
import NewProjectPage from './pages/projects/NewProjectPage';
import DomainsPage from './pages/domains/DomainsPage';
import NewDomainPage from './pages/domains/NewDomainPage';
import DatabasesPage from './pages/dbs/DatabasesPage';
import NewDatabasePage from './pages/dbs/NewDatabasePage';
import WebServersPage from './pages/web-servers/WebServersPage';
import NewSitePage from './pages/web-servers/NewSitePage';
import ServicesPage from './pages/ServicesPage';
import FileManagerPage from './pages/file-manager/FileManagerPage';
import FileEditorPage from './pages/file-manager/FileEditorPage';
import LogsPage from './pages/LogsPage';
import FirewallPage from './pages/firewall/FirewallPage';
import NewFirewallRulePage from './pages/firewall/NewFirewallRulePage';
import SshKeysPage from './pages/ssh-keys/SshKeysPage';
import NewSshKeyPage from './pages/ssh-keys/NewSshKeyPage';
import BackupSchedulePage from './pages/backups/BackupSchedulePage';
import BackupsPage from './pages/backups/BackupsPage';
import SettingsPage from './pages/settings/SettingsPage';
import ReplaceTotpPage from './pages/settings/ReplaceTotpPage';
import RecoveryCodesPage from './pages/settings/RecoveryCodesPage';
import UsersPage from './pages/users/UsersPage';
import NewUserPage from './pages/users/NewUserPage';
import UiKitPage from './pages/UiKitPage';
import JobPage from './pages/JobPage';

export function App() {
	return (
		<Routes>
			<Route element={<MainLayout />}>
				<Route path="/" element={<DashboardPage />} />
				<Route path="/projects" element={<ProjectsPage />} />
				<Route path="/projects/new" element={<NewProjectPage />} />
				<Route path="/domains" element={<DomainsPage />} />
				<Route path="/domains/new" element={<NewDomainPage />} />
				<Route path="/dbs" element={<DatabasesPage />} />
				<Route path="/dbs/new" element={<NewDatabasePage />} />
				<Route path="/web-servers" element={<WebServersPage />} />
				<Route path="/web-servers/new" element={<NewSitePage />} />
				<Route path="/services" element={<ServicesPage />} />
				{/* Rendered by MainLayout, so its sessions survive leaving the page. */}
				<Route path="/terminal" element={null} />
				<Route path="/file-manager" element={<FileManagerPage />} />
				<Route path="/file-manager/edit" element={<FileEditorPage />} />
				<Route path="/logs" element={<LogsPage />} />
				<Route path="/firewall" element={<FirewallPage />} />
				<Route path="/firewall/new" element={<NewFirewallRulePage />} />
				<Route path="/ssh-keys" element={<SshKeysPage />} />
				<Route path="/ssh-keys/new" element={<NewSshKeyPage />} />
				<Route path="/backups" element={<BackupsPage />} />
				<Route path="/backups/schedule" element={<BackupSchedulePage />} />
				<Route path="/jobs/:id" element={<JobPage />} />
				<Route path="/settings" element={<SettingsPage />} />
				<Route path="/settings/totp" element={<ReplaceTotpPage />} />
				<Route path="/settings/recovery-codes" element={<RecoveryCodesPage />} />
				<Route path="/users" element={<UsersPage />} />
				<Route path="/users/new" element={<NewUserPage />} />
				<Route path="/ui-kit" element={<UiKitPage />} />
			</Route>
			<Route path="*" element={<NotFoundPage />} />
			<Route path="/login" element={<AuthPage />} />
		</Routes>
	);
}
