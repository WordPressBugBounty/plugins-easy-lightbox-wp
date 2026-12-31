/**
 * StackPreview — Stacked Covers shown at work, in its lock's upgrade card.
 *
 * This build draws every album flat (`albumStackedCovers` falls back to off), so
 * the switch's card is the one place a Free user can see what the deck looks like.
 * A sentence says it; this shows it, fast: the card is often open for a second or
 * two, so the drawing has to make its point at once. One cover with three sheets
 * behind it spreads into ShapedGallery Pro's Tonal Fan the moment the card opens,
 * then moves straight on through Tabbed Index (two strips, as Pro draws it), Soft
 * Float and Page Edge — Pro's four decks, in Pro's order — about a second each, and
 * gathers to spread again: a 5s loop.
 *
 * Under the deck, the style it shows is named, with Pro's names, and four dots
 * mark which of the four it is: someone who sees one move still learns there is a
 * choice of decks, not one effect. The sheets wear Pro's sheet tones (Pro's
 * style.scss, "Stacked covers"), deepest darkest, so the drawing is the deck the
 * page would draw.
 *
 * Decoration only: `aria-hidden`, because the card's title and sentence already say
 * what the feature is. The motion is CSS (album/editor.scss, "Stacked Covers
 * preview"), and a visitor who asks for reduced motion sees the Fan, still, named.
 *
 * @return {JSX.Element} Preview.
 */
import { __ } from '@wordpress/i18n';

export default function StackPreview() {
	const styles = [
		__( 'Tonal Fan', 'easy-lightbox-wp' ),
		__( 'Tabbed Index', 'easy-lightbox-wp' ),
		__( 'Soft Float', 'easy-lightbox-wp' ),
		__( 'Page Edge', 'easy-lightbox-wp' ),
	];

	return (
		<div className="sp-shaped-album-stack-preview" aria-hidden="true">
			<div className="sp-shaped-album-stack-preview__stage">
				<div className="sp-shaped-album-stack-preview__deck">
					<span className="sp-shaped-album-stack-preview__sheet" />
					<span className="sp-shaped-album-stack-preview__sheet" />
					<span className="sp-shaped-album-stack-preview__sheet" />
					<span className="sp-shaped-album-stack-preview__cover">
						<span className="sp-shaped-album-stack-preview__sun" />
						<span className="sp-shaped-album-stack-preview__hill" />
					</span>
				</div>
			</div>
			<div className="sp-shaped-album-stack-preview__caption">
				<span className="sp-shaped-album-stack-preview__names">
					{ styles.map( ( name ) => (
						<span key={ name } className="sp-shaped-album-stack-preview__name">
							{ name }
						</span>
					) ) }
				</span>
				<span className="sp-shaped-album-stack-preview__dots">
					{ styles.map( ( name ) => (
						<span key={ name } className="sp-shaped-album-stack-preview__dot" />
					) ) }
				</span>
			</div>
		</div>
	);
}
