/**
 * Layout Settings source row — the active layout's name, a "Change Layout" link
 * beside it, and the mosaic preview underneath. Sits at the top of the Layout
 * Settings panel (see the Figma design).
 *
 * The link opens the block toolbar's own Change Layout panel, in the toolbar's
 * place (`shared`, from the editor's `useLayoutPopover()`): one panel, opened from
 * either door, always under the toolbar button. With an album's cover selected the
 * link puts the album's toolbar back first (`shared.reveal`). Only while the toolbar
 * has no Change Layout at all (an empty block, the toolbar hidden while typing)
 * does the link open the same cards itself (`picker`: the gallery's layouts and
 * handler, or an album's Grid + locked Metro from `albumLayoutPicker()`), beside the
 * sidebar so it covers none of the panel.
 *
 * A text link rather than the pair of outlined buttons this row once carried under
 * the preview: one quiet action where the reader is already looking at the layout's
 * name. Edit Gallery stays in the toolbar only.
 *
 * The preview reuses the picker's `LayoutPreview` so it never drifts from the
 * layout cards.
 *
 * @param {Object}  props
 * @param {string}  props.layout   Active layout id.
 * @param {Object}  props.picker   `ChangeLayoutPopover` props (`value`, `onApply`, …).
 * @param {?Object} [props.shared] The toolbar's panel state (`useLayoutPopover()`).
 * @return {JSX.Element} Source row.
 */
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { LAYOUTS } from '@shaped-gallery/picker';
import { LayoutPreview } from '@shaped-gallery/picker/LayoutCard';
import ChangeLayoutPopover from './ChangeLayoutPopover';

/**
 * The link itself, whichever panel it opens.
 *
 * @param {Object}    props
 * @param {boolean}   props.isOpen          Whether its panel is open.
 * @param {string}    props.toggleClassName Its panel's trigger class.
 * @param {Function}  props.onToggle        Open or close its panel.
 * @param {?Function} [props.toggleRef]     Its own panel's anchor ref.
 * @return {JSX.Element} Link.
 */
function ChangeLink( { isOpen, toggleClassName, onToggle, toggleRef } ) {
	return (
		<button
			type="button"
			ref={ toggleRef }
			className={ `sp-shaped-gallery-layout-source__change ${ toggleClassName }` }
			aria-expanded={ isOpen }
			onClick={ onToggle }
		>
			{ __( 'Change Layout', 'easy-lightbox-wp' ) }
		</button>
	);
}

export default function LayoutSource( { layout, picker, shared = null } ) {
	const active = LAYOUTS.find( ( item ) => item.id === layout ) || LAYOUTS[ 0 ];
	const [ row, setRow ] = useState( null );

	return (
		<div className="sp-shaped-gallery-layout-source" ref={ setRow }>
			<div className="sp-shaped-gallery-layout-source__head">
				<span className="sp-shaped-gallery-layout-source__label">{ active.label }</span>
				{ shared && ( shared.anchor?.isConnected || shared.reveal || shared.open ) ? (
					<ChangeLink
						isOpen={ shared.open }
						toggleClassName={ shared.toggleClassName }
						onToggle={ () => {
							if ( shared.anchor?.isConnected || shared.open ) {
								shared.setOpen( ( prev ) => ! prev );
								return;
							}
							shared.reveal?.();
							shared.setOpen( true );
						} }
					/>
				) : (
					<ChangeLayoutPopover
						{ ...picker }
						popoverProps={ { anchor: row, placement: 'left-start', offset: 36 } }
					>
						{ ( props ) => <ChangeLink { ...props } /> }
					</ChangeLayoutPopover>
				) }
			</div>
			<div className="sp-shaped-gallery-layout-source__preview" aria-hidden="true">
				<LayoutPreview layout={ active } />
			</div>
		</div>
	);
}
