/**
 * LayoutPicker — the single shared layout-selection component.
 *
 * Used unchanged in BOTH the Gutenberg block (edit.jsx) and the standalone
 * "Add New Gallery" admin page (headless editor hosts the same block), and as a
 * new Album's first paint (`album/AlbumSetup.jsx`) with the album's own cards
 * (`layouts`) — so the two blocks start the same way. An album's Pro layouts are
 * drawn here as the gallery's are, as upgrade cards (`LayoutCard`): one look for
 * every locked preset on this screen, as in its compact Change Layout. Extracted
 * from the prototype `Component` (data model, first-card-auto-select, Apply
 * handler).
 *
 * Two bands, not four: the header carries the lockup and Apply, the body carries
 * the cards. The search field and the footer Apply bar were dropped — the whole
 * registry (§6.5) fits on two rows, so filtering it cost a control and a band
 * without ever shortening the list, and one Apply in the header beats a footer
 * the user has to scroll past the cards to reach.
 */
import { useState, useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { PickerLogoMark } from '@shaped-gallery/icons';
import { GALLERY_PRO_LAYOUTS, layoutCards } from './layouts.data';
import LayoutCard from './LayoutCard';

/**
 * @param {Object}   props
 * @param {string}   [props.value]      Currently selected layout id.
 * @param {Function} props.onApply      Called with the chosen layout id on Apply.
 * @param {string}   [props.applyLabel] Apply button label.
 * @param {?Array}   [props.layouts]    Layout ids to offer (an album's, `ALBUM_LAYOUTS`);
 *                                      null offers every gallery layout. Pro ones are
 *                                      upgrade cards either way.
 * @param {Function} [props.locks]      `( id ) => boolean`: a rendered layout the list's
 *                                      owner locks, drawn as an upgrade card too
 *                                      (`layoutCards()`).
 * @param {string}   [props.title]      The lockup's name, the brand by default; an Album
 *                                      names itself, so it is not read as a Gallery.
 * @param {Element}  [props.mark]       The lockup's 40px mark, the brand's by default.
 * @param {string}   [props.subtitle]   The line under the title: what is being built.
 * @return {JSX.Element} Picker.
 */
export default function LayoutPicker( {
	value,
	onApply,
	applyLabel,
	layouts = null,
	locks = null,
	title,
	mark,
	subtitle,
} ) {
	const { offered, locked } = layoutCards( layouts, locks );
	const [ selected, setSelected ] = useState( value || '' );

	// First card auto-selected on mount (replicates prototype componentDidMount).
	useEffect( () => {
		if ( ! selected ) {
			const first = offered[ 0 ];
			if ( first ) {
				setSelected( first.id );
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return (
		<div className="sp-shaped-gallery-picker">
			<div className="sp-shaped-gallery-picker__head">
				<div className="sp-shaped-gallery-picker__title">
					<span className="sp-shaped-gallery-picker__logo" aria-hidden="true">
						{ mark || <PickerLogoMark /> }
					</span>
					<div className="sp-shaped-gallery-picker__titles">
						<h2>{ title || __( 'ShapedGallery', 'easy-lightbox-wp' ) }</h2>
						<p>{ subtitle || __( 'Choose a layout to start building your gallery', 'easy-lightbox-wp' ) }</p>
					</div>
				</div>
				<button
					type="button"
					className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary sp-shaped-gallery-picker__apply"
					disabled={ ! selected }
					onClick={ () => selected && onApply( selected ) }
				>
					{ applyLabel || __( 'Apply Layout', 'easy-lightbox-wp' ) }
				</button>
			</div>

			<div className="sp-shaped-gallery-picker__grid">
				{ offered.map( ( layout ) => (
					<LayoutCard
						key={ layout.id }
						layout={ layout }
						selected={ selected === layout.id }
						onSelect={ setSelected }
					/>
				) ) }
				{ /* After the real cards, never among them: locked, they upgrade
				   rather than select (see LayoutCard). */ }
				{ ! layouts &&
					GALLERY_PRO_LAYOUTS.map( ( layout ) => (
						<LayoutCard key={ layout.id } layout={ layout } />
					) ) }
				{ locked.map( ( layout ) => (
					<LayoutCard key={ layout.id } layout={ layout } />
				) ) }
			</div>
		</div>
	);
}
