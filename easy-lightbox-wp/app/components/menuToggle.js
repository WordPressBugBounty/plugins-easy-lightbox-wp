/**
 * useMenuToggle — the disclosure behind the small switchers beside a control's
 * label (device, unit): a button that opens a menu of choices.
 *
 * The menus used to answer only `:hover`. Hidden with `visibility: hidden`, their
 * buttons were out of the tab order, so a keyboard user could reach no device and
 * no unit at all. Hover still opens them (CSS); this adds the button's own state:
 * click or Enter opens, Escape or focus leaving closes, and a pick hands focus back
 * to the button so the keyboard is never stranded inside a menu that just shut.
 *
 * Escape is swallowed only while the menu is open — closed, the editor still hears
 * it (deselecting the block, closing the sidebar).
 *
 * Dependency-light on purpose (§6.7): React state and a ref, nothing else.
 */
import { useRef, useState } from '@wordpress/element';

/**
 * @param {Function} [onOpen] Called just before the menu opens (to place it).
 * @return {{open: boolean, toggleProps: Object, wrapProps: Object, pick: Function}} Parts.
 */
export default function useMenuToggle( onOpen ) {
	const [ open, setOpen ] = useState( false );
	const toggle = useRef();

	const close = () => {
		setOpen( false );
		toggle.current?.focus();
	};

	return {
		open,
		toggleProps: {
			ref: toggle,
			type: 'button',
			'aria-haspopup': 'true',
			'aria-expanded': open,
			onClick: () => {
				if ( ! open && onOpen ) {
					onOpen();
				}
				setOpen( ! open );
			},
		},
		wrapProps: {
			onKeyDown: ( event ) => {
				if ( open && 'Escape' === event.key ) {
					event.stopPropagation();
					event.preventDefault();
					close();
				}
			},
			onBlur: ( event ) => {
				if ( ! event.currentTarget.contains( event.relatedTarget ) ) {
					setOpen( false );
				}
			},
		},
		/**
		 * Wrap a choice's handler: run it, then close the menu with focus on the button.
		 *
		 * @param {Function} choose The choice's own handler.
		 * @return {Function} Click handler.
		 */
		pick: ( choose ) => () => {
			choose();
			close();
		},
	};
}
