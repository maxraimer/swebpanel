import { useEffect, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import { TbDots } from 'react-icons/tb';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';

export interface MenuAction {
	icon: IconType;
	label: string;
	onSelect?: () => void;
	to?: string;
	isDanger?: boolean;
	isDisabled?: boolean;
}

// null in the list draws a divider.
export type MenuEntry = MenuAction | null;

interface MenuPosition {
	top?: number;
	bottom?: number;
	right: number;
}

const itemHeight = 34;

// Under the button, or above it when there is no room below; null when the button is off screen.
function placeBelow(button: HTMLElement, count: number): MenuPosition | null {
	const rect = button.getBoundingClientRect();
	if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) {
		return null;
	}
	const right = window.innerWidth - rect.right;
	const height = count * itemHeight + 8;
	const opensUp = rect.bottom + height > window.innerHeight;
	return opensUp ? { bottom: window.innerHeight - rect.top + 4, right } : { top: rect.bottom + 4, right };
}

// The "⋯" menu of a table row. Rendered in a portal with fixed positioning, so the scrollable
// table cannot clip it; opens upwards when there is no room below.
// `icon` and `title` change the trigger (default: "⋯", «Інші дії»).
export default function ActionsMenu({ label, items, revealOnHover = false, icon: TriggerIcon = TbDots, title = 'Інші дії' }: { label: string; items: MenuEntry[]; revealOnHover?: boolean; icon?: IconType; title?: string }) {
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
		// Scrolling (also the browser's own, when it brings the focused button into view) moves
		// the menu with its button; it closes once the button leaves the screen.
		function follow() {
			if (buttonRef.current) {
				setPosition(placeBelow(buttonRef.current, items.length));
			}
		}
		document.addEventListener('mousedown', close);
		document.addEventListener('scroll', follow, true);
		document.addEventListener('keydown', closeOnEscape);
		return () => {
			document.removeEventListener('mousedown', close);
			document.removeEventListener('scroll', follow, true);
			document.removeEventListener('keydown', closeOnEscape);
		};
	}, [position, items.length]);

	// Keyboard users land on the first item when the menu opens.
	const isOpen = position !== null;
	useEffect(() => {
		if (isOpen) {
			menuRef.current?.querySelector<HTMLElement>('a, button:not(:disabled)')?.focus();
		}
	}, [isOpen]);

	function toggle() {
		if (position || !buttonRef.current) {
			setPosition(null);
			return;
		}
		setPosition(placeBelow(buttonRef.current, items.length));
	}

	function select(action: MenuAction) {
		setPosition(null);
		action.onSelect?.();
	}

	function onMenuKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
			return;
		}
		event.preventDefault();
		const focusable = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('a, button:not(:disabled)') ?? []);
		const index = focusable.indexOf(document.activeElement as HTMLElement);
		const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
		focusable[(next + focusable.length) % focusable.length]?.focus();
	}

	const visibility = position ? 'opacity-100 btn-active' : revealOnHover ? 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100' : '';

	return (
		<>
			<button ref={buttonRef} className={`btn btn-ghost btn-xs btn-square ${visibility}`} aria-label={label} title={title} aria-haspopup="menu" aria-expanded={position !== null} onClick={toggle}>
				<TriggerIcon className="size-4" />
			</button>

			{position && createPortal(
				<ul ref={menuRef} role="menu" className="menu fixed z-50 w-56 p-1 rounded-box border border-base-content/10 bg-base-200 shadow-lg" style={position} onKeyDown={onMenuKeyDown}>
					{items.map((item, index) => {
						if (item === null) {
							return <li key={`divider-${index}`} aria-hidden="true" />;
						}
						const content = (
							<>
								<item.icon className="size-4" />
								{item.label}
							</>
						);
						const className = item.isDanger ? 'text-error' : '';
						return (
							<li key={item.label} role="none" className={item.isDisabled ? 'menu-disabled' : ''}>
								{item.to
									? <Link role="menuitem" to={item.to} className={className} onClick={() => setPosition(null)}>{content}</Link>
									: <button role="menuitem" className={className} disabled={item.isDisabled} onClick={() => select(item)}>{content}</button>}
							</li>
						);
					})}
				</ul>,
				document.body,
			)}
		</>
	);
}
