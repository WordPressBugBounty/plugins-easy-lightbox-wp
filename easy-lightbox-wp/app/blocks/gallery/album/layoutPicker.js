/**
 * An album's Change Layout (§26): what both of its doors open — the block toolbar
 * (`AlbumToolbar`) and the "Change Layout" link above the Layout Settings preview
 * (`LayoutSource`) — so the two always offer the same cards and write the same way.
 *
 * Pro offers Grid, Metro, Carousel, Masonry, Justified and Staggered for an album.
 * Here the capability map (`albumProLayouts`) offers Grid and Masonry and locks the
 * other four: the picker draws each as the gallery draws its Pro layouts, an
 * upgrade card that opens the upgrade page and applies nothing. Justified is one
 * this build renders (a gallery offers it), so the map's answer is passed as
 * `locks` rather than read from the layout registry (`layoutCards()`). The
 * cards carry the lock on their own, so the picker adds no line under them. The
 * selected card is the layout the page draws, so a Pro album stored as Metro shows
 * Grid selected. The
 * locks live in the picker only: a second locked row under the panel's preview
 * showed the same lock twice, one click apart.
 */
import { FEATURE, clampAttributes, isLockedValue } from '@shaped-gallery/components/pro/features';
import { ALBUM_LAYOUTS, ALBUM_PROVIDER } from './kinds';

/**
 * `ChangeLayoutPopover` props for an album.
 *
 * @param {string}   layout        The album's stored layout.
 * @param {Function} setAttributes `( patch ) => void`, for the album's attributes.
 * @return {Object} Picker props (`value`, `layouts`, `locks`, `onApply`).
 */
export function albumLayoutPicker( layout, setAttributes ) {
	return {
		value: clampAttributes( { provider: ALBUM_PROVIDER, layout } ).layout,
		layouts: ALBUM_LAYOUTS,
		locks: ( id ) => isLockedValue( FEATURE.ALBUM_PRO_LAYOUTS, id ),
		onApply: ( next ) => setAttributes( { layout: next } ),
	};
}
