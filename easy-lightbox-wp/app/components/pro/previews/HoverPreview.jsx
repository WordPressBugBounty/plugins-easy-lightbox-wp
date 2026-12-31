/**
 * HoverPreview — Pro's hover animations shown at work, beside the Hover Animations
 * bullet of a Pro note (the gallery's Image & Video note, the album's Style note).
 *
 * "Tilt" or "Color Pop" means little as a word, and this build has no runtime for
 * either, so the bullet's picture is the one place a Free user sees them. One
 * photo; a pointer comes to rest on it and it zooms, then lifts, tilts and pops
 * into color — Pro's four, about a second each, the pointer leaving between them:
 * a 4.4s loop. Each move is Pro's (its style.scss, "Hover Animations"), drawn a
 * little larger so it reads at this size.
 *
 * Under the photo the animation in view is named, with Pro's names, and four dots
 * mark which of the four it is.
 *
 * Reduced motion shows Lift, still: the one move that reads without motion.
 *
 * @return {JSX.Element} Preview.
 */
import { __ } from '@wordpress/i18n';
import { Names, Photo, Pointer } from './parts';
import './previews.scss';

export default function HoverPreview() {
	return (
		<div className="sp-shaped-gallery-pro-preview is-hover" aria-hidden="true">
			<span className="sp-shaped-gallery-pro-preview__stage">
				<span className="sp-shaped-gallery-pro-preview__tile">
					<Photo kind="lake" />
				</span>
				<Pointer />
			</span>
			<Names
				names={ [
					__( 'Zoom', 'easy-lightbox-wp' ),
					__( 'Lift', 'easy-lightbox-wp' ),
					__( 'Tilt', 'easy-lightbox-wp' ),
					__( 'Color Pop', 'easy-lightbox-wp' ),
				] }
			/>
		</div>
	);
}
