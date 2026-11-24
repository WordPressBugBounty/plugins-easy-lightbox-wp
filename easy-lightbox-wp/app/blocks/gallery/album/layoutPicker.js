/**
 * An album's Change Layout (§26): what both of its doors open — the block toolbar
 * (`AlbumToolbar`) and the "Change Layout" link above the Layout Settings preview
 * (`LayoutSource`) — so the two always offer the same cards and write the same way.
 *
 * Pro offers Grid and Metro for an album. Here the capability map locks Metro
 * (`albumMetroLayout`): the picker draws it as a `ProLock` card whose upgrade card
 * floats beside it and which applies nothing, and the selected card is the layout
 * the page draws, so a Pro album stored as Metro shows Grid selected. Metro lives in
 * the picker only: a second locked Metro row under the panel's preview showed the
 * same lock twice, one click apart.
 */
import { __ } from '@wordpress/i18n';
import { FEATURE, clampAttributes } from '@shaped-gallery/components/pro/features';
import { ALBUM_LAYOUTS, ALBUM_PROVIDER } from './kinds';

/**
 * The line under the album's layout cards: what the album shows instead of Metro.
 *
 * @return {string} Text.
 */
export function metroHint() {
	return __( 'Albums use Grid on the Free plan. Metro is part of Pro.', 'easy-lightbox-wp' );
}

/**
 * `ChangeLayoutPopover` props for an album.
 *
 * @param {string}   layout        The album's stored layout.
 * @param {Function} setAttributes `( patch ) => void`, for the album's attributes.
 * @return {Object} Picker props (`value`, `layouts`, `lockFeature`, `footer`, `onApply`).
 */
export function albumLayoutPicker( layout, setAttributes ) {
	return {
		value: clampAttributes( { provider: ALBUM_PROVIDER, layout } ).layout,
		layouts: ALBUM_LAYOUTS,
		lockFeature: FEATURE.ALBUM_METRO_LAYOUT,
		footer: metroHint(),
		onApply: ( next ) => setAttributes( { layout: next } ),
	};
}
