/**
 * usePeek — the hover / focus / tap behaviour behind every floating Pro card.
 *
 * Shared by `useProLock` (a locked control's upgrade card) and the feature list of
 * `ProNotice` (a listed option's preview), so both open, swap and close the same
 * way:
 *
 * - PEEK — pointer rest (`OPEN_DELAY`) or keyboard focus opens the card without
 *   moving focus. The pointer can travel into it (the close waits `CLOSE_DELAY`),
 *   and moving to the next trigger of the same group swaps the card at once, the
 *   way a tooltip group does.
 * - PIN — a click, a tap or Enter/Space keeps it open. Touch has no hover, so this
 *   is touch's way in. Escape or a second click closes it.
 *
 * The hook owns state and timers only; the caller draws the trigger (spreading
 * `triggerProps()`) and the card (spreading `cardProps` on its root), and decides
 * what a pinned card is — a dialog with focus inside it (`useProLock`) or a picture
 * that closes once its trigger loses focus (`blurCloses`, the notice's previews,
 * which hold nothing to focus).
 */
import { useEffect, useRef, useState } from '@wordpress/element';

/**
 * How long the pointer rests on a trigger before its card peeks, in ms. Long
 * enough that a pointer passing over one on its way elsewhere opens nothing, short
 * enough that one stopping on it sees the card at once.
 */
export const OPEN_DELAY = 100;

/** How long a peeking card waits for the pointer to reach it, in ms. */
export const CLOSE_DELAY = 200;

/**
 * How long after a card closes a click on its own trigger is read as the end of
 * that close, in ms. Clicking the trigger of a pinned card blurs the card first,
 * which closes it a moment before the click lands; without this, that click would
 * pin the card straight back.
 */
const REOPEN_GUARD = 400;

/**
 * Whether a control took focus from the keyboard. A mouse press focuses a button
 * too (outside Safari), and a peek there would race the click that pins.
 *
 * @param {Element} node Focused control.
 * @return {boolean} Keyboard focus.
 */
function isKeyboardFocus( node ) {
	try {
		return node.matches( ':focus-visible' );
	} catch {
		return false;
	}
}

/**
 * @param {Object}  [options]
 * @param {boolean} [options.blurCloses=false] Close a pinned card too when its
 *                                             trigger loses focus.
 * @return {{ open: ?Object, triggerProps: Function, cardProps: Object, close: Function }} Peek.
 */
export default function usePeek( { blurCloses = false } = {} ) {
	const [ open, setOpen ] = useState( null );

	// Timers and the last close outlive a render; `current` mirrors `open` for them.
	const current = useRef( null );
	const timer = useRef();
	const quiet = useRef( { key: null, at: 0 } );
	current.current = open;

	const clear = () => {
		window.clearTimeout( timer.current );
		timer.current = undefined;
	};

	useEffect( () => clear, [] );

	// A trigger can leave the page with its card open (the Change Layout popover
	// closing around it): forget the card rather than keep it anchored to nothing.
	useEffect( () => {
		if ( open && ! open.anchor?.isConnected ) {
			setOpen( null );
		}
	} );

	/**
	 * Close whatever is open. The trigger it belonged to stays quiet until the
	 * pointer or focus leaves it, so a card closed with Escape does not peek again
	 * the moment focus returns.
	 */
	const close = () => {
		clear();
		if ( current.current ) {
			quiet.current = { key: current.current.key, at: Date.now() };
		}
		setOpen( null );
	};

	const peek = ( key, label, anchor ) => {
		clear();
		if ( quiet.current.key === key || current.current?.pinned ) {
			return;
		}
		setOpen( { key, label, anchor, pinned: false } );
	};

	const leave = () => {
		clear();
		timer.current = window.setTimeout( () => {
			if ( current.current && ! current.current.pinned ) {
				setOpen( null );
			}
		}, CLOSE_DELAY );
	};

	/**
	 * Event props for one trigger.
	 *
	 * @param {string} key     Which trigger, when several share the card.
	 * @param {string} [label] What the card names (a layout's label).
	 * @return {Object} Event handlers.
	 */
	const triggerProps = ( key, label = '' ) => ( {
		onClick: ( event ) => {
			event.preventDefault();
			clear();
			if ( open?.key === key && open.pinned ) {
				close();
				return;
			}
			if ( quiet.current.key === key && Date.now() - quiet.current.at < REOPEN_GUARD ) {
				return;
			}
			quiet.current = { key: null, at: 0 };
			setOpen( { key, label, anchor: event.currentTarget, pinned: true } );
		},
		onMouseEnter: ( event ) => {
			const anchor = event.currentTarget;
			clear();
			if ( open?.key === key ) {
				return;
			}
			// A card already peeking means the reader is moving along a group:
			// swap at once instead of making them wait again.
			const delay = open && ! open.pinned ? 0 : OPEN_DELAY;
			timer.current = window.setTimeout( () => peek( key, label, anchor ), delay );
		},
		onMouseLeave: () => {
			if ( quiet.current.key === key ) {
				quiet.current = { ...quiet.current, key: null };
			}
			leave();
		},
		onFocus: ( event ) => {
			if ( isKeyboardFocus( event.currentTarget ) ) {
				peek( key, label, event.currentTarget );
			}
		},
		onBlur: () => {
			if ( quiet.current.key === key ) {
				quiet.current = { ...quiet.current, key: null };
			}
			if ( open?.key !== key ) {
				return;
			}
			if ( blurCloses && open.pinned ) {
				close();
			} else if ( ! open.pinned ) {
				leave();
			}
		},
		onKeyDown: ( event ) => {
			if ( 'Escape' === event.key && current.current ) {
				event.preventDefault();
				event.stopPropagation();
				close();
			}
		},
	} );

	// The pointer inside the card keeps it open; leaving it starts the close.
	const cardProps = { onMouseEnter: clear, onMouseLeave: leave };

	return { open, triggerProps, cardProps, close };
}
