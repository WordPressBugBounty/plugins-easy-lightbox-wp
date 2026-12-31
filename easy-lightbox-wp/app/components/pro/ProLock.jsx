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
 *   moment (`ProBadge` `hoverLabel`), so the mark itself says what is on offer —
 *   unless the lock passes `rolls={ false }`: a small control whose card already
 *   opens on hover (a switch, a filter pill) keeps its PRO, so two things do not
 *   move at once in a few pixels.
 * - PIN — a click, a tap or Enter/Space keeps it open as a small non-modal dialog:
 *   focus moves to Upgrade to Pro and Tab stays inside it. Touch has no hover, so
 *   this is touch's way in. Escape, a click outside or a second click on the control
 *   closes it and focus returns to the control.
 * - A screen reader hears the sentence as the control's description
 *   (`aria-describedby`) on focus, so nobody has to activate a lock to learn why it
 *   is one; the PRO pill is heard as "(Pro feature)" in its name.
 *
 * The peek / pin timing is `usePeek`'s, shared with the pictures a Pro note's
 * bullets open (`ProNotice`), so every floating Pro card behaves alike.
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
 * A lock may open its card on a picture of the feature at work (`preview`, drawn
 * above the title — Stacked Covers' moving deck): the sentence says what Pro adds,
 * the picture shows it, for a feature this build cannot draw on the canvas. It is
 * decoration: the card's title and sentence still say everything.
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
import { __ } from '@wordpress/i18n';
import ProBadge from './ProBadge';
import ProNotice from './ProNotice';
import usePeek from './usePeek';
import { upsell } from './features';
import './editor.scss';

export { OPEN_DELAY, CLOSE_DELAY } from './usePeek';

/**
 * The PRO pill inside a lock: the kit's badge for the eye, rolling to "Upgrade"
 * while the lock is hovered, focused or open, and a phrase for the ear so the
 * button's name says the control is locked rather than broken.
 *
 * @param {Object}  [props]
 * @param {boolean} [props.rolls=true] Whether the pill rolls to "Upgrade"; false
 *                                     keeps it reading PRO.
 * @return {JSX.Element} Pill.
 */
export function ProPill( { rolls = true } = {} ) {
	return (
		<>
			<span className="sp-shaped-gallery-pro-lock__pill" aria-hidden="true">
				<ProBadge isInline isSmall hoverLabel={ rolls ? __( 'Upgrade', 'easy-lightbox-wp' ) : '' } />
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
 * @param {?Node}    [options.preview]   Drawn at the top of the card.
 * @return {{ lockProps: Function, note: JSX.Element, openKey: ?string, close: Function }} Lock.
 */
export function useProLock( feature, { anchor: groupAnchor = null, placement = 'bottom-start', preview = null } = {} ) {
	const noteId = useInstanceId( useProLock, 'sp-shaped-gallery-pro-note' );
	const descId = `${ noteId }-description`;
	const { open, triggerProps, cardProps, close } = usePeek();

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
			...triggerProps( key, label ),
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
						{ ...cardProps }
					>
						<ProNotice upsell={ copy } preview={ preview } />
					</div>
				</Popover>
			) }
		</>
	);

	return { lockProps, note, openKey: open?.key ?? null, close };
}

/**
 * @param {Object}  props
 * @param {string}  props.feature      Capability-map feature id.
 * @param {string}  [props.label]      What the card names (a layout's label).
 * @param {string}  [props.className]  Extra classes for the button.
 * @param {?Node}   [props.preview]    Drawn at the top of the card.
 * @param {boolean} [props.rolls=true] Whether the pill rolls to "Upgrade" (`ProPill`).
 * @param {Node}    props.children     The control's own content.
 * @return {JSX.Element} The locked control and its note.
 */
export default function ProLock( { feature, label = '', className = '', preview = null, rolls = true, children } ) {
	const { lockProps, note } = useProLock( feature, { preview } );

	return (
		<>
			<button { ...lockProps( feature, label ) } className={ `sp-shaped-gallery-pro-lock ${ className }`.trim() }>
				{ children }
				<ProPill rolls={ rolls } />
			</button>
			{ note }
		</>
	);
}
