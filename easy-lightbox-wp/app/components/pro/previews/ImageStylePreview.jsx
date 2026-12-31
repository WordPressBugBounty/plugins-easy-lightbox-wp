/**
 * ImageStylePreview — ShapedGallery Pro's image styling shown at work, beside its
 * bullet in a Pro note (the album's Style note, the gallery's Image & Video note).
 *
 * The three are words a reader has to imagine — a ratio, a filter, an overlay — so
 * each scene shows the one photo changing:
 *
 * - `aspect`  — one cover reshapes through 1:1, 4:3, 16:9 and 3:4, cropping the
 *               same photo, each ratio named: Pro crops every cover to one ratio.
 * - `filter`  — the photo takes Brightness, Saturation, Hue and Blur in turn (four
 *               of Pro's Image Filter sliders), each named, settling back between
 *               them so the change reads against the original. Blur comes last:
 *               shown first, a blurred photo reads as a loading or broken preview.
 * - `overlay` — the pointer rests on the photo and a solid colour overlay fades
 *               in, then a gradient one: Pro's two overlay types, set per Normal /
 *               Hover state.
 * - `filter-overlay` — the two in one, for the gallery's single "Image Filter &
 *               Overlay" bullet: the photo takes Hue, then a solid overlay, then
 *               a gradient one, then Blur — last, for the same reason — each named.
 *
 * Reduced motion freezes each on a frame that still shows the option: 4:3, the
 * Brightness filter, the solid overlay (under the pointer, in `overlay`).
 */
import { __, _x } from '@wordpress/i18n';
import { Names, Photo, Pointer } from './parts';
import './previews.scss';

const SCENES = {
	aspect: {
		draw: () => (
			<span className="sp-shaped-gallery-pro-preview__crop">
				<Photo kind="sunset" />
			</span>
		),
		// Ratios read the same in every language.
		names: () => [ '1:1', '4:3', '16:9', '3:4' ],
	},
	filter: {
		draw: () => (
			<span className="sp-shaped-gallery-pro-preview__frame">
				<Photo kind="lake" />
			</span>
		),
		names: () => [
			__( 'Brightness', 'easy-lightbox-wp' ),
			__( 'Saturation', 'easy-lightbox-wp' ),
			__( 'Hue', 'easy-lightbox-wp' ),
			__( 'Blur', 'easy-lightbox-wp' ),
		],
	},
	overlay: {
		draw: () => (
			<>
				<span className="sp-shaped-gallery-pro-preview__frame">
					<Photo kind="forest" />
					<span className="sp-shaped-gallery-pro-preview__overlay is-solid" />
					<span className="sp-shaped-gallery-pro-preview__overlay is-gradient" />
				</span>
				<Pointer />
			</>
		),
		names: () => [
			_x( 'Solid', 'image overlay type', 'easy-lightbox-wp' ),
			_x( 'Gradient', 'image overlay type', 'easy-lightbox-wp' ),
		],
	},
	'filter-overlay': {
		draw: () => (
			<span className="sp-shaped-gallery-pro-preview__frame">
				<Photo kind="lake" />
				<span className="sp-shaped-gallery-pro-preview__overlay is-solid" />
				<span className="sp-shaped-gallery-pro-preview__overlay is-gradient" />
			</span>
		),
		names: () => [
			__( 'Hue', 'easy-lightbox-wp' ),
			_x( 'Solid', 'image overlay type', 'easy-lightbox-wp' ),
			_x( 'Gradient', 'image overlay type', 'easy-lightbox-wp' ),
			__( 'Blur', 'easy-lightbox-wp' ),
		],
	},
};

/**
 * @param {Object} props
 * @param {string} props.scene `aspect`, `filter`, `overlay` or `filter-overlay`.
 * @return {JSX.Element} Preview.
 */
export default function ImageStylePreview( { scene } ) {
	const { draw: Scene, names } = SCENES[ scene ];

	return (
		<div className={ `sp-shaped-gallery-pro-preview is-image-style is-${ scene }` } aria-hidden="true">
			<span className="sp-shaped-gallery-pro-preview__stage">
				<Scene />
			</span>
			<Names names={ names() } />
		</div>
	);
}
