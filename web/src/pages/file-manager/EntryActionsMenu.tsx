import { useEffect, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import { TbCopy, TbCursorText, TbCut, TbDots, TbDownload, TbEye, TbFolderOpen, TbPencil, TbTrash } from 'react-icons/tb';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';

interface EntryActionsMenuProps {
	name: string;
	path: string;
	isFolder: boolean;
	isEditable: boolean;
}

interface MenuPosition {
	top?: number;
	bottom?: number;
	right: number;
}

const menuHeight = 280;

function MenuItem({ icon: Icon, label, to, className = '' }: { icon: IconType; label: string; to?: string; className?: string }) {
	const content = (
		<>
			<Icon className="size-4" />
			{label}
		</>
	);
	return <li>{to ? <Link to={to} className={className}>{content}</Link> : <button className={className}>{content}</button>}</li>;
}

// The "⋯" menu of a file manager row. Rendered in a portal with fixed positioning, so the
// scrollable table cannot clip it; opens upwards when there is no room below.
export default function EntryActionsMenu({ name, path, isFolder, isEditable }: EntryActionsMenuProps) {
	const buttonRef = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLUListElement>(null);
	const [position, setPosition] = useState<MenuPosition | null>(null);

	useEffect(() => {
		if (!position) {
			return;
		}
		function close(event: Event) {
			const target = event.target as Node;
			if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) {
				return;
			}
			setPosition(null);
		}
		function closeOnEscape(event: KeyboardEvent) {
			if (event.key === 'Escape') {
				setPosition(null);
				buttonRef.current?.focus();
			}
		}
		document.addEventListener('mousedown', close);
		document.addEventListener('scroll', close, true);
		document.addEventListener('keydown', closeOnEscape);
		return () => {
			document.removeEventListener('mousedown', close);
			document.removeEventListener('scroll', close, true);
			document.removeEventListener('keydown', closeOnEscape);
		};
	}, [position]);

	function toggle() {
		if (position || !buttonRef.current) {
			setPosition(null);
			return;
		}
		const rect = buttonRef.current.getBoundingClientRect();
		const right = window.innerWidth - rect.right;
		const opensUp = rect.bottom + menuHeight > window.innerHeight;
		setPosition(opensUp ? { bottom: window.innerHeight - rect.top + 4, right } : { top: rect.bottom + 4, right });
	}

	const editorUrl = `/file-manager/edit?path=${encodeURIComponent(path)}`;

	return (
		<>
			<button ref={buttonRef} className={`btn btn-ghost btn-xs btn-square ${position ? 'opacity-100 btn-active' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`} aria-label={`Дії для ${name}`} aria-haspopup="menu" aria-expanded={position !== null} onClick={toggle}>
				<TbDots className="size-4" />
			</button>

			{position && createPortal(
				<ul ref={menuRef} role="menu" className="menu fixed z-50 w-52 p-1 rounded-box border border-base-content/10 bg-base-200 shadow-lg" style={position}>
					{isFolder && <MenuItem icon={TbFolderOpen} label="Відкрити" />}
					{isEditable && <MenuItem icon={TbEye} label="Переглянути" to={`${editorUrl}&mode=view`} />}
					{isEditable && <MenuItem icon={TbPencil} label="Редагувати" to={editorUrl} />}
					{!isFolder && !isEditable && <MenuItem icon={TbDownload} label="Завантажити" />}
					<li aria-hidden="true" />
					<MenuItem icon={TbCursorText} label="Перейменувати" />
					<MenuItem icon={TbCopy} label="Копіювати" />
					<MenuItem icon={TbCut} label="Вирізати" />
					<li aria-hidden="true" />
					<MenuItem icon={TbTrash} label="Видалити" className="text-error" />
				</ul>,
				document.body,
			)}
		</>
	);
}
