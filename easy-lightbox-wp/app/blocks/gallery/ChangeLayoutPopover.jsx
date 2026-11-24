/**
 * ChangeLayoutPopover — the compact "Change Layout" panel from the Figma design
 * (node 3011:54473). Picking a card applies the layout immediately and closes
 * the panel — no search, no category tabs, no Apply step, unlike the full-page
 * `LayoutPicker` used for the empty-gallery first paint (see edit.jsx).
 *
 * Open/anchor/click-outside handling mirrors `SpPopover`
 * (app/components/popover): a new component exists because that one always
 * renders its own toggle button, and this one instead wraps an existing trigger
 * via a render-prop so it keeps its own markup and styling.
 *
 * Two controls open it: the block toolbar's Change Layout and the "Change Layout"
 * link above the Layout Settings preview (`LayoutSource`). They open ONE panel, in
 * ONE place — under the toolbar button, wherever it was opened from — so the
 * reader meets the same panel at the same spot either way. The block's editor owns
 * that panel's state (`useLayoutPopover()`) and hands it to both: the toolbar's
 * instance (`shared`) draws the panel and publishes its button as the anchor, and
 * the link only toggles it. An album with a cover selected shows the cover's tools
 * instead, so the link first puts the album's toolbar back (`reveal`) and the panel
 * opens under its button as usual. Only where the toolbar has no Change Layout at
 * all (an empty block, the toolbar hidden while typing) does the link open an
 * instance of its own (`LayoutSource`).
 *
 * An album (§26) offers its own layouts (`layouts`, Pro's prop): Grid, and Metro
 * as a lock (`lockFeature`) — the Pro layouts in that list are drawn as `ProLock`
 * cards whose upgrade card floats beside them (on hover or focus, pinned by a
 * click) and apply nothing. A gallery keeps the cards it always had, Pro layouts
 * opening the upgrade page.
 *
 * @param {Object}   props
 * @param {string}   props.value          Active layout id.
 * @param {Function} props.onApply        Called with the chosen layout id.
 * @param {Function} props.children       Render prop, `( { isOpen, toggleRef, toggleClassName, onToggle } ) => Node`.
 * @param {?Array}   [props.layouts]      Layout ids to offer (an album's are Grid and Metro); null offers every layout.
 * @param {string}   [props.lockFeature]  Capability-map feature whose card a locked layout in `layouts` shows.
 * @param {Node}     [props.footer]       A line under the cards.
 * @param {Object}   [props.popoverProps] Where it opens (`anchor`, `placement`, `offset`);
 *                                        under the trigger by default.
 * @param {?Object}  [props.shared]       State from `useLayoutPopover()`, when another
 *                                        control opens this same panel.
 * @return {JSX.Element} Popover.
 */
import { Popover } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { getRandomId } from '@shaped-gallery/controls';
import { LAYOUTS, PRO_LAYOUTS } from '@shaped-gallery/picker';
import LayoutCard, { LayoutPreview } from '@shaped-gallery/picker/LayoutCard';
import { ProPill, useProLock } from '@shaped-gallery/components/pro';
import { FEATURE } from '@shaped-gallery/components/pro/features';

/**
 * A Change Layout panel's state, for an editor whose toolbar and sidebar both open
 * it: whether it is open, the toolbar button it opens under (null while that button
 * is not on screen), and the class every one of its triggers carries, so a click on
 * any of them toggles rather than counting as a click outside.
 *
 * @param {Object}    [options]        Options.
 * @param {?Function} [options.reveal] Bring the toolbar's Change Layout back when
 *                                     something else holds the toolbar (a selected
 *                                     cover); null when nothing needs doing.
 * @return {{ open: boolean, setOpen: Function, anchor: ?Element, publish: Function, release: Function, reveal: ?Function, toggleClassName: string }} State.
 */
export function useLayoutPopover( { reveal = null } = {} ) {
	const [ open, setOpen ] = useState( false );
	const [ anchor, setAnchor ] = useState( null );
	// Unique per panel so its triggers' clicks are never mistaken for an outside
	// click by another panel on the page.
	const [ uniqueId ] = useState( () => `sp-shaped-gallery-layout-popover-${ getRandomId() }` );

	// The toolbar button, as of now — read after a tick, when state may lag.
	const live = useRef( null );
	const publish = useCallback( ( node ) => {
		live.current = node;
		setAnchor( node );
	}, [] );

	// The toolbar's instance has left. Close the panel unless a button is back by
	// the next tick: the block toolbar's fill can mount its contents twice as it
	// returns (a cover deselected by `reveal`), and closing on the first unmount
	// would shut the panel the reader just opened. Gone for good (a cover selected,
	// the block deselected), it closes, so it never reopens stale.
	const release = useCallback( () => {
		window.setTimeout( () => {
			if ( ! live.current?.isConnected ) {
				setOpen( false );
			}
		} );
	}, [] );

	return {
		open,
		setOpen,
		anchor,
		publish,
		release,
		reveal,
		uniqueId,
		toggleClassName: `sp-shaped-gallery-layout-popover__toggle ${ uniqueId }`,
	};
}

export default function ChangeLayoutPopover( {
	value,
	onApply,
	children,
	layouts = null,
	lockFeature = FEATURE.GALLERY_PRO_LAYOUTS,
	footer = null,
	popoverProps = {},
	shared = null,
} ) {
	const own = useLayoutPopover();
	const { open, setOpen, uniqueId, toggleClassName } = shared || own;
	const [ toggleNode, setToggleNode ] = useState( null );

	// Shared: tell the other trigger where the panel opens, and let the panel go
	// when this button leaves (`release()`).
	const publish = shared?.publish;
	useEffect( () => {
		if ( ! publish ) {
			return;
		}
		publish( toggleNode );
		return () => publish( null );
	}, [ publish, toggleNode ] );

	const release = shared?.release;
	useEffect( () => () => release?.(), [ release ] );

	useEffect( () => {
		if ( ! open ) {
			return;
		}
		const clickOutside = ( event ) => {
			const inContent = event.target.closest( '.sp-shaped-gallery-layout-popover__content' );
			const onToggleEl = event.target.closest( `.sp-shaped-gallery-layout-popover__toggle.${ uniqueId }` );
			if ( ! inContent && ! onToggleEl ) {
				setOpen( false );
			}
		};
		window.addEventListener( 'click', clickOutside );
		return () => window.removeEventListener( 'click', clickOutside );
	}, [ open, uniqueId ] );

	const { lockProps, note } = useProLock( lockFeature );
	const offered = layouts ? LAYOUTS.filter( ( layout ) => layouts.includes( layout.id ) ) : LAYOUTS;
	const locked = layouts ? PRO_LAYOUTS.filter( ( layout ) => layouts.includes( layout.id ) ) : [];

	const select = ( layoutId ) => {
		onApply( layoutId );
		setOpen( false );
	};

	// Drawn once there is something to open against: a toolbar that has just come
	// back (`reveal`) is opened before its button has mounted.
	const anchor = popoverProps.anchor ?? toggleNode;

	return (
		<>
			{ children( {
				isOpen: open,
				toggleRef: setToggleNode,
				toggleClassName,
				onToggle: () => setOpen( ( prev ) => ! prev ),
			} ) }
			{ open && anchor && (
				<Popover placement="bottom-start" offset={ 8 } shift flip { ...popoverProps } anchor={ anchor }>
					{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions */ }
					<div className="sp-shaped-gallery-layout-popover__content" onClick={ ( event ) => event.stopPropagation() }>
						<div className="sp-shaped-gallery-layout-popover__grid">
							{ offered.map( ( layout ) => (
								<LayoutCard
									key={ layout.id }
									layout={ layout }
									selected={ value === layout.id }
									compact
									onSelect={ select }
								/>
							) ) }
							{ ! layouts &&
								PRO_LAYOUTS.map( ( layout ) => (
									<LayoutCard key={ layout.id } layout={ layout } compact />
								) ) }
							{ locked.map( ( layout ) => (
								<button
									key={ layout.id }
									{ ...lockProps( layout.id, layout.label ) }
									className="sp-shaped-gallery-card is-compact sp-shaped-gallery-pro-lock-card"
									data-layout={ layout.id }
								>
									<span className="sp-shaped-gallery-card__preview">
										<LayoutPreview layout={ layout } />
									</span>
									<span className="sp-shaped-gallery-card__label">{ layout.label }</span>
									<ProPill />
								</button>
							) ) }
						</div>
						{ locked.length > 0 && note }
						{ footer && <p className="sp-shaped-gallery-layout-popover__footer">{ footer }</p> }
					</div>
				</Popover>
			) }
		</>
	);
}
