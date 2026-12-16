import { TbLayoutSidebarLeftCollapse, TbLayoutSidebarLeftExpand } from 'react-icons/tb';

export default function SidebarCollapseButton({ isCollapsed, setIsCollapsed }: { isCollapsed: boolean; setIsCollapsed: (value: boolean) => void }) {
	return (
		<button aria-label={isCollapsed ? 'Розгорнути меню' : 'Згорнути меню'} className="btn btn-ghost hover:btn-neutral btn-sm px-1.75" onClick={() => setIsCollapsed(!isCollapsed)}>
			{isCollapsed ? <TbLayoutSidebarLeftExpand className="text-base-content size-4" /> : <TbLayoutSidebarLeftCollapse className="text-base-content size-4" />}
		</button>
	);
}
