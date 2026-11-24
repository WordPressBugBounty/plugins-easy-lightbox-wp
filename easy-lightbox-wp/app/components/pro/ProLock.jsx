/**
 * ProLock — a Pro control drawn where it lives, and locked (§26).
 *
 * The one pattern every album lock uses (Metro covers, a custom cover, Stacked
 * covers, Password visibility, Add to Album, the Pro layouts in New Gallery): the
 * control stays in place, legible and focusable, carries a PRO pill, and its upgrade
 * card — "<Feature> is a Pro feature", one sentence, Upgrade to Pro and Compare
 * plans — floats beside it. It changes nothing else.
 *
 * The card comes to the reader, not the other way round. A control that only
 * explained itself once clicked asked people to click something they had just been
 * told was unavailable, and most never did, so they never learnt why it was locked or
 * what Pro would add. So:
 *
 * - PEEK — pointer rest (`OPEN_DELAY`) or keyboard focus shows the card without
 *   moving focus. The pointer can travel into it to follow a link (the close waits
 *   `CLOSE_DELAY`), and moving to the next lock of the same group swaps the card at
 *   once, the way a tooltip group does. The pill rolls to "Upgrade" at the same
 *   moment (`ProBadge` `hoverLabel`), so the mark itself says what is on offer.
 * - PIN — a click, a tap or Enter/Space keeps it open as a small non-modal dialog:
 *   focus moves to Upgrade to Pro and Tab stays inside it. Touch has no hover, so
 *   this is touch's way in. Escape, a click outside or a second click on the control
 *   closes it and focus returns to the control.
 * - A screen reader hears the sentence as the control's description
 *   (`aria-describedby`) on focus, so nobody has to activate a lock to learn why it
 *   is one; the PRO pill is heard as "(Pro feature)" in its name.
 *
 * It floats (core `Popover`) instead of opening in the flow, so nothing in the
 * sidebar, a modal or the dashboard's bar jumps when it appears.
 *
 * - A real `<button aria-disabled="true">`, never `disabled`: a disabled button
 *   leaves the tab order and cannot say why it is unavailable, which is the one
 *   thing this control is for. Like every teaser in this kit it never WRITES: there
 *   is no setter to call.
 * - The card's copy and both links come from the capability map
 *   (`upsell( feature )`), so no lock spells a Pro value, a sentence or a URL out.
 * - Escape closes the card and stops there — a lock inside a modal or another
 *   popover never closes it. When no card is open, Escape is left alone.
 *
 * `useProLock()` is the behaviour alone, for a surface that draws its own control
 * (the layout lists, where several locks share one card); `ProLock` is the usual
 * button. Either way the surface renders `note` once, beside its locks: it holds
 * the description they point at and, while one is open, the card. A list of locks
 * that wraps passes its own box as `anchor`, so the card opens under the whole
 * list: anchored to one lock, it would cover the next row's and the pointer could
 * never reach them. A lock inside a list that has no room under it (`ProSelect`'s
 * menu) passes `placement` to open the card beside the list instead, where it
 * covers none of the list's other choices.
 */
import { Popover, VisuallyHidden } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import ProBadge from './ProBadge';
import ProNotice from './ProNotice';
import { upsell } from './features';
import './editor.scss';

/**
 * How long the pointer rests on a lock before its card peeks, in ms. Long enough
 * that a pointer passing over a lock on its way elsewhere opens nothing, short
 * enough that one stopping on it sees the card at once.
 */
export const OPEN_DELAY = 100;

/** How long a peeking card waits for the pointer to reach it, in ms. */
export const CLOSE_DELAY = 200;

/**
 * How long after a card closes a click on its own control is read as the end of
 * that close, in ms. Clicking the control of a pinned card blurs the card first,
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
 * The PRO pill inside a lock: the kit's badge for the eye, rolling to "Upgrade"
 * while the lock is hovered, focused or open, and a phrase for the ear so the
 * button's name says the control is locked rather than broken.
 *
 * @return {JSX.Element} Pill.
 */
export function ProPill() {
	return (
		<>
			<span className="sp-shaped-gallery-pro-lock__pill" aria-hidden="true">
				<ProBadge isInline isSmall hoverLabel={ __( 'Upgrade', 'easy-lightbox-wp' ) } />
			</span>
			<VisuallyHidden as="span">{ __( '(Pro feature)', 'easy-lightbox-wp' ) }</VisuallyHidden>
		</>
	);
}

/**
 * A lock's behaviour: which of its controls has its card open, the props each
 * control takes, and the note (description + card) the surface renders once.
 *
 * @param {string}   feature             Capability-map feature id (`FEATURE.*`).
 * @param {Object}   [options]           Options.
 * @param {?Element} [options.anchor]    What the card opens against, for a group of
 *                                       locks; each lock's own box by default.
 * @param {string}   [options.placement] Where the card opens against it; under it,
 *                                       left-aligned, by default.
 * @return {{ lockProps: Function, note: JSX.Element, openKey: ?string, close: Function }} Lock.
 */
export function useProLock( feature, { anchor: groupAnchor = null, placement = 'bottom-start' } = {} ) {
	const noteId = useInstanceId( useProLock, 'sp-shaped-gallery-pro-note' );
	const descId = `${ noteId }-description`;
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

	// A control can leave the page with its card open (the Change Layout popover
	// closing around it): forget the card rather than keep it anchored to nothing.
	useEffect( () => {
		if ( open && ! open.anchor?.isConnected ) {
			setOpen( null );
		}
	} );

	/**
	 * Close whatever is open. The control it belonged to stays quiet until the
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
	 * Props for one locked control.
	 *
	 * @param {string} [key]   Which control, when several share the card.
	 * @param {string} [label] What the card names (a layout's label).
	 * @return {Object} Button props.
	 */
	const lockProps = ( key = feature, label = '' ) => {
		const isPinned = open?.key === key && open.pinned;

		return {
			type: 'button',
			'aria-disabled': 'true',
			'aria-haspopup': 'dialog',
			'aria-expanded': isPinned,
			'aria-controls': isPinned ? noteId : undefined,
			'aria-describedby': descId,
			'data-sp-pro-lock': '',
			onClick: ( event ) => {
				event.preventDefault();
				clear();
				if ( isPinned ) {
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
				if ( open?.key === key && ! open.pinned ) {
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
		};
	};

	const copy = upsell( feature, { label: open?.label || '' } );
	const cardAnchor = groupAnchor?.isConnected ? groupAnchor : open?.anchor;

	const note = (
		<>
			<VisuallyHidden as="span" id={ descId }>
				{ copy.description }
			</VisuallyHidden>
			{ open && cardAnchor?.isConnected && (
				<Popover
					// A new instance when a peek is pinned: focus moves in, Tab stays
					// in and focus comes back on close only for a dialog that MOUNTS as
					// one. It mounts already placed, so there is no visible jump.
					key={ open.pinned ? 'pinned' : 'peek' }
					anchor={ cardAnchor }
					placement={ placement }
					offset={ 8 }
					shift
					animate={ ! open.pinned }
					focusOnMount={ open.pinned ? 'firstElement' : false }
					onClose={ close }
					className="sp-shaped-gallery-pro-lock__popover"
				>
					<div
						id={ noteId }
						className="sp-shaped-gallery-pro-lock__card"
						role={ open.pinned ? 'dialog' : undefined }
						aria-label={ open.pinned ? copy.title : undefined }
						onMouseEnter={ clear }
						onMouseLeave={ leave }
					>
						<ProNotice upsell={ copy } />
					</div>
				</Popover>
			) }
		</>
	);

	return { lockProps, note, openKey: open?.key ?? null, close };
}

/**
 * @param {Object} props
 * @param {string} props.feature     Capability-map feature id.
 * @param {string} [props.label]     What the card names (a layout's label).
 * @param {string} [props.className] Extra classes for the button.
 * @param {Node}   props.children    The control's own content.
 * @return {JSX.Element} The locked control and its note.
 */
export default function ProLock( { feature, label = '', className = '', children } ) {
	const { lockProps, note } = useProLock( feature );

	return (
		<>
			<button { ...lockProps( feature, label ) } className={ `sp-shaped-gallery-pro-lock ${ className }`.trim() }>
				{ children }
				<ProPill />
			</button>
			{ note }
		</>
	);
}
