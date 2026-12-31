/**
 * ProtectPreview — ShapedGallery Pro's image protection shown at work, beside its
 * bullet in a Pro note (the gallery's Image & Video note, the dashboard's Lightbox
 * note).
 *
 * Photographers upgrade to protect their work, but "Image Watermark" and "Right
 * Click Protection" are promises until they are seen:
 *
 * - `watermark`   — a © mark stamps onto the photo and settles there, a smaller
 *                   one in its corner.
 * - `right-click` — a pointer right-clicks the photo; instead of the browser's
 *                   menu (with its Save Image As…), a Protected note pops up.
 *
 * Reduced motion freezes each on the mark in place, or the note shown.
 */
import { _x } from '@wordpress/i18n';
import { Icon, Photo, Pointer } from './parts';
import './previews.scss';

const SCENES = {
	watermark: () => (
		<span className="sp-shaped-gallery-pro-preview__frame">
			{ /* Blue sky and hill behind the mark, so the white © reads clearly. */ }
			<Photo kind="lake" />
			<span className="sp-shaped-gallery-pro-preview__stamp">
				<Icon name="copyright" size={ 26 } />
			</span>
			<span className="sp-shaped-gallery-pro-preview__corner">
				<Icon name="copyright" size={ 10 } />
			</span>
		</span>
	),
	'right-click': () => (
		<>
			<span className="sp-shaped-gallery-pro-preview__frame">
				<Photo kind="forest" />
			</span>
			<span className="sp-shaped-gallery-pro-preview__ripple" />
			<span className="sp-shaped-gallery-pro-preview__toast">
				<Icon name="shield" size={ 12 } />
				{ _x( 'Protected', 'note shown when a visitor right-clicks a protected image', 'easy-lightbox-wp' ) }
			</span>
			<Pointer />
		</>
	),
};

/**
 * @param {Object} props
 * @param {string} props.scene `watermark` or `right-click`.
 * @return {JSX.Element} Preview.
 */
export default function ProtectPreview( { scene } ) {
	const Scene = SCENES[ scene ];

	return (
		<div className={ `sp-shaped-gallery-pro-preview is-protect is-${ scene }` } aria-hidden="true">
			<span className="sp-shaped-gallery-pro-preview__stage">
				<Scene />
			</span>
		</div>
	);
}
