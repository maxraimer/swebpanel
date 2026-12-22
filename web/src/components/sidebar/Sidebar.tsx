import { useState, useEffect } from 'react';
import SidebarMenuLink from './SidebarMenuLink';
import { TbArchive, TbBox, TbDatabase, TbFolder, TbHome, TbKey, TbLogs, TbRouter, TbServerCog, TbSettings, TbShieldLock, TbTerminal2, TbUser, TbWorld } from 'react-icons/tb';
import SidebarDivider from './SidebarDivider';
import SidebarCollapseButton from './SidebarCollapseButton';
import SidebarElevation from './SidebarElevation';
import SidebarUser from './SidebarUser';

export default function Sidebar() {
	const [isCollapsed, setIsCollapsed] = useState<boolean>(() => localStorage.getItem('sidebar-collapsed') === 'true');

	useEffect(() => {
		localStorage.setItem('sidebar-collapsed', String(isCollapsed));
	}, [isCollapsed]);

	return (
		<div className={`bg-base-200 h-screen shrink-0 ${isCollapsed ? 'w-16' : 'w-64'} transition-all duration-300 p-4 flex flex-col justify-between`}>

			<ul className="menu w-full p-0 gap-2 flex-nowrap overflow-y-auto overflow-x-hidden min-h-0">
				<SidebarMenuLink to="/" title="Дашборд" icon={<TbHome className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarDivider title="Сайти" isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/projects" title="Проекти" icon={<TbBox className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/domains" title="Домени" icon={<TbWorld className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/dbs" title="Бази даних" icon={<TbDatabase className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/web-servers" title="Веб-сервери" icon={<TbRouter className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarDivider title="Сервер" isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/services" title="Сервіси" icon={<TbServerCog className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/terminal" title="Термінал" icon={<TbTerminal2 className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/file-manager" title="Файловий менеджер" icon={<TbFolder className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/logs" title="Журнал" icon={<TbLogs className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarDivider title="Безпека" isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/firewall" title="Файрвол" icon={<TbShieldLock className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/ssh-keys" title="SSH ключі" icon={<TbKey className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/backups" title="Резервні копії" icon={<TbArchive className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarDivider title="Система" isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/settings" title="Налаштування" icon={<TbSettings className="size-4" />} isCollapsed={isCollapsed} />
				<SidebarMenuLink to="/users" title="Користувачі" icon={<TbUser className="size-4" />} isCollapsed={isCollapsed} />
			</ul>

			<div className="flex flex-col gap-2 pt-2">
				<SidebarElevation isCollapsed={isCollapsed} />
				<div className={`flex gap-2 ${isCollapsed ? 'flex-col items-center' : 'items-center'}`}>
					<SidebarUser isCollapsed={isCollapsed} />
					<SidebarCollapseButton isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />
				</div>
			</div>
		</div>
	);
};
