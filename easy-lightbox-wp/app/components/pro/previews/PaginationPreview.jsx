/**
 * PaginationPreview — ShapedGallery Pro's pagination modes shown at work, beside
 * their bullets in the Ajax Pagination note.
 *
 * This build's pagination only knows Load More, so these pictures are the one place
 * a Free user sees the other two:
 *
 * - `number`   — six photos over a page-number bar (‹ 1 2 3 ›, Pro's Number +
 *                Arrow). The pointer clicks 2, then 3, then 1, and each click swaps
 *                the page of photos and marks its number.
 * - `infinite` — a gallery scrolls; at its foot a spinner turns and the next row
 *                of photos arrives on its own, then the same again: Infinity Load,
 *                with no button to press.
 *
 * Reduced motion freezes each on a frame that still shows the mode: page 2 picked,
 * or the spinner loading the next row.
 */
import { Photo, Pointer } from './parts';
import './previews.scss';

/** The three pages of the Number scene, six photos each. */
const PAGES = [
	[ 'lake', 'sunset', 'forest', 'city', 'lake', 'sunset' ],
	[ 'forest', 'city', 'lake', 'sunset', 'forest', 'city' ],
	[ 'sunset', 'lake', 'city', 'forest', 'sunset', 'lake' ],
];

/** The rows of the Infinity Load scene; the last two arrive as it scrolls. */
const ROWS = [
	[ 'lake', 'sunset', 'forest' ],
	[ 'city', 'lake', 'sunset' ],
	[ 'forest', 'city', 'lake' ],
	[ 'sunset', 'forest', 'city' ],
	[ 'lake', 'city', 'sunset' ],
];

/**
 * A run of photos in drawing order. The lists are fixed and never reordered, so a
 * position is a stable key.
 *
 * @param {Object}        props
 * @param {Array<string>} props.kinds     Photo kinds.
 * @param {string}        props.className Wrapper class.
 * @return {JSX.Element} Photos.
 */
function Photos( { kinds, className } ) {
	return (
		<span className={ className }>
			{ kinds.map( ( kind, index ) => (
				// eslint-disable-next-line react/no-array-index-key
				<Photo key={ index } kind={ kind } />
			) ) }
		</span>
	);
}

const SCENES = {
	number: () => (
		<>
			<span className="sp-shaped-gallery-pro-preview__pages">
				{ PAGES.map( ( kinds, index ) => (
					// eslint-disable-next-line react/no-array-index-key
					<Photos key={ index } kinds={ kinds } className="sp-shaped-gallery-pro-preview__page" />
				) ) }
			</span>
			<span className="sp-shaped-gallery-pro-preview__numbers">
				<span className="sp-shaped-gallery-pro-preview__step is-prev" />
				<span className="sp-shaped-gallery-pro-preview__number">1</span>
				<span className="sp-shaped-gallery-pro-preview__number">2</span>
				<span className="sp-shaped-gallery-pro-preview__number">3</span>
				<span className="sp-shaped-gallery-pro-preview__step is-next" />
			</span>
			<Pointer />
		</>
	),
	infinite: () => (
		<>
			<span className="sp-shaped-gallery-pro-preview__window">
				<span className="sp-shaped-gallery-pro-preview__feed">
					{ ROWS.map( ( kinds, index ) => (
						// eslint-disable-next-line react/no-array-index-key
						<Photos key={ index } kinds={ kinds } className="sp-shaped-gallery-pro-preview__feed-row" />
					) ) }
					<span className="sp-shaped-gallery-pro-preview__spinner" />
					<span className="sp-shaped-gallery-pro-preview__spinner" />
				</span>
			</span>
			<span className="sp-shaped-gallery-pro-preview__scrollbar">
				<span className="sp-shaped-gallery-pro-preview__thumb-bar" />
			</span>
		</>
	),
};

/**
 * @param {Object} props
 * @param {string} props.scene `number` or `infinite`.
 * @return {JSX.Element} Preview.
 */
export default function PaginationPreview( { scene } ) {
	const Scene = SCENES[ scene ];

	return (
		<div className={ `sp-shaped-gallery-pro-preview is-pagination is-${ scene }` } aria-hidden="true">
			<span className="sp-shaped-gallery-pro-preview__stage">
				<Scene />
			</span>
		</div>
	);
}
