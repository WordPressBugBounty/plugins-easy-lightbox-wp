/**
 * SearchPreview — Live Image Search shown at work, in its lock's upgrade card.
 *
 * This build has no search runtime (`GalleryOptions::normalize()` drops
 * `filterSearch`), so the switch's card is the one place a Free user can see what
 * the search does. A search field sits over six photos. The moment the card opens
 * a word is typed into it, letter by letter, and while it is still being typed the
 * photos that do not match drop away and the two that do move to the front — the
 * results follow the typing, which is what "live" means here. The word is cleared
 * and every photo comes back: a 4.8s loop.
 *
 * The word is translatable, so its letters are counted here (`--sp-fs-letters`):
 * the CSS types it in that many steps, whatever the language.
 *
 * Decoration only: `aria-hidden`, because the card's title and sentence already say
 * what the feature is. The motion is CSS (filter-search/editor.scss), and a visitor
 * who asks for reduced motion sees the word typed and its results, still.
 *
 * @return {JSX.Element} Preview.
 */
import { __, _x } from '@wordpress/i18n';
import './editor.scss';

/** The photos, in their unfiltered order: the two sunsets are the word's matches. */
const TILES = [ 'nature', 'sunset', 'city', 'city', 'nature', 'sunset' ];

export default function SearchPreview() {
	/* translators: One short word typed into the Live Image Search preview; the sunset photos are its results. */
	const word = _x( 'sunset', 'search word in the Live Image Search preview', 'easy-lightbox-wp' );

	return (
		<div className="sp-shaped-gallery-fs-preview is-search" aria-hidden="true">
			<div className="sp-shaped-gallery-fs-preview__field">
				<span className="sp-shaped-gallery-fs-preview__glass" />
				<span className="sp-shaped-gallery-fs-preview__entry">
					<span className="sp-shaped-gallery-fs-preview__placeholder">{ __( 'Search', 'easy-lightbox-wp' ) }</span>
					<span className="sp-shaped-gallery-fs-preview__text" style={ { '--sp-fs-letters': Array.from( word ).length } }>
						<span className="sp-shaped-gallery-fs-preview__query">{ word }</span>
						<span className="sp-shaped-gallery-fs-preview__caret" />
					</span>
				</span>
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
