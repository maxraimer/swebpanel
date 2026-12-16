import { Route, Routes } from 'react-router';
import MainLayout from './layouts/MainLayout';
import NotFoundPage from './pages/NotFoundPage';
import AuthPage from './pages/AuthPage';
import TerminalPage from './pages/TerminalPage';
import FileManagerPage from './pages/FileManagerPage';

export function App() {
	return (
		<Routes>
			<Route element={<MainLayout />}>
				<Route path="/" element={<h1>Дашборд</h1>} />
				<Route path="/projects" element={<h1>Проекти</h1>} />
				<Route path="/domains" element={<h1>Домени</h1>} />
				<Route path="/dbs" element={<h1>Бази даних</h1>} />
				<Route path="/web-servers" element={<h1>Веб-сервери</h1>} />
				<Route path="/services" element={<h1>Сервіси</h1>} />
				<Route path="/terminal" element={<TerminalPage />} />
				<Route path="/file-manager" element={<FileManagerPage />} />
				<Route path="/logs" element={<h1>Журнал</h1>} />
				<Route path="/firewall" element={<h1>Файрвол</h1>} />
				<Route path="/ssh-keys" element={<h1>SSH ключі</h1>} />
				<Route path="/backups" element={<h1>Резервні копії</h1>} />
				<Route path="/settings" element={<h1>Налаштування</h1>} />
				<Route path="/users" element={<h1>Користувачі</h1>} />
			</Route>
			<Route path="*" element={<NotFoundPage />} />
			<Route path="/login" element={<AuthPage />} />
		</Routes>
	);
}
