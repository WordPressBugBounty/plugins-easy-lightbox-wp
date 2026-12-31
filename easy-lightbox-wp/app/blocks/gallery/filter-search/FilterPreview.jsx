/**
 * FilterPreview — Category Filter shown at work, in its lock's upgrade card.
 *
 * This build has no filter runtime (`GalleryOptions::normalize()` drops
 * `filterSearch`), so the switch's card is the one place a Free user can see what
 * the filter does. A sentence says it; this shows it, fast: the card is often open
 * for a second or two. A filter bar — All, then two categories — sits over six
 * photos of both kinds. The moment the card opens the second pill is tapped: the
 * other kind's photos drop away and the rest close up in order. Then the third
 * pill, then All again, which brings every photo back: a 4.8s loop.
 *
 * Decoration only: `aria-hidden`, because the card's title and sentence already say
 * what the feature is. The motion is CSS (filter-search/editor.scss), and a visitor
 * who asks for reduced motion sees the first category picked, still.
 *
 * @return {JSX.Element} Preview.
 */
import { __, _x } from '@wordpress/i18n';
import './editor.scss';

/** The photos, in their All order: each kind alternates, so a pick visibly reflows. */
const TILES = [ 'nature', 'city', 'nature', 'city', 'nature', 'city' ];

export default function FilterPreview() {
	const pills = [
		__( 'All', 'easy-lightbox-wp' ),
		_x( 'Nature', 'example category in the Category Filter preview', 'easy-lightbox-wp' ),
		_x( 'City', 'example category in the Category Filter preview', 'easy-lightbox-wp' ),
	];

	return (
		<div className="sp-shaped-gallery-fs-preview is-filter" aria-hidden="true">
			<div className="sp-shaped-gallery-fs-preview__pills">
				{ pills.map( ( name ) => (
					<span key={ name } className="sp-shaped-gallery-fs-preview__pill">
						{ name }
					</span>
				) ) }
			</div>
			<div className="sp-shaped-gallery-fs-preview__grid">
				{ TILES.map( ( kind, index ) => (
					// A fixed drawing, never reordered: the position is the identity.
					// eslint-disable-next-line react/no-array-index-key
					<span key={ index } className={ `sp-shaped-gallery-fs-preview__tile is-${ kind }` } />
				) ) }
			</div>
		</div>
	);
}
