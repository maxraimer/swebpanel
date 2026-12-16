import { Outlet } from 'react-router';
import Sidebar from '../components/sidebar/Sidebar';

export default function MainLayout() {
	return (
		<div className="flex h-screen overflow-hidden bg-base-300">
			<Sidebar />
			<main className="flex-1 min-w-0 p-4 overflow-y-auto">
				<Outlet />
			</main>
		</div>
	);
}
