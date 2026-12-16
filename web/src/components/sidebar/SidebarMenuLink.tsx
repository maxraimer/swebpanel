import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink } from 'react-router';

export default function SidebarMenuLink({ to, title, icon, isCollapsed }: { to: string; title: string; icon: React.ReactNode; isCollapsed: boolean }) {
	const ref = useRef<HTMLLIElement>(null);
	const [tipPosition, setTipPosition] = useState<{ top: number; left: number } | null>(null);

	function showTip() {
		if (!isCollapsed || !ref.current) {
			return;
		}
		const rect = ref.current.getBoundingClientRect();
		setTipPosition({ top: rect.top + rect.height / 2, left: rect.right + 8 });
	}

	function hideTip() {
		setTipPosition(null);
	}

	return (
		<li ref={ref} className="w-full" onMouseEnter={showTip} onMouseLeave={hideTip} onFocus={showTip} onBlur={hideTip}>
			<NavLink to={to} className="w-full h-8 px-2 py-0 content-center overflow-hidden">
				{icon}
				<span className="whitespace-nowrap">{title}</span>
			</NavLink>

			{tipPosition && createPortal(
				<div role="tooltip" className="fixed z-50 -translate-y-1/2 px-2 py-1 rounded-field bg-neutral text-neutral-content text-sm whitespace-nowrap pointer-events-none" style={{ top: tipPosition.top, left: tipPosition.left }}>
					{title}
				</div>,
				document.body,
			)}
		</li>
	);
}
