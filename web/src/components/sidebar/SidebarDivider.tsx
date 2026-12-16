export default function SidebarDivider({ title, isCollapsed }: { title: string; isCollapsed: boolean }) {
	return (
		<li className="p-0">
			<div className={`menu-title p-0 flex items-center px-2 mt-1 text-base-content/50 transition-all duration-300 ${isCollapsed ? 'gap-0' : 'gap-2'}`}>
				<span className={`text-sm whitespace-nowrap overflow-hidden transition-all duration-300 ${isCollapsed ? 'max-w-0' : 'max-w-40'}`}>
					{title}
				</span>
				<div className="h-px flex-1 bg-base-content/10" />
			</div>
		</li>
	);
}
