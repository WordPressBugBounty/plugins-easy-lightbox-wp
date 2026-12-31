/**
 * LightboxPreview — one of ShapedGallery Pro's lightbox options shown at work,
 * beside its bullet in a Pro note (the block's Image Click Action note, the
 * dashboard's Lightbox note).
 *
 * The lightbox is what this plugin is installed for, so its Pro options are the
 * ones a Free user is most likely to want, and the least likely to picture from a
 * name. Each scene makes its point inside the first second and loops in about 4s:
 *
 * - `icon`        — a pointer moves along three photos; the one it rests on shows
 *                   Pro's expand icon in its corner.
 * - `caption`     — the lightbox changes photo, and each photo's title and caption
 *                   rise in under it.
 * - `toolbar`     — the toolbar's buttons appear; the pointer zooms the photo in,
 *                   opens Share, then downloads.
 * - `thumbnails`  — the pointer clicks along a strip of thumbnails and the
 *                   lightbox follows.
 * - `theme`       — the lightbox turns from dark to light and back, its switch
 *                   flipping with it.
 * - `autoplay`    — the photos advance on their own, a bar timing each, and the
 *                   last runs on into the first.
 * - `transition`  — one photo change after another in Fade, Slide, Zoom In-Out and
 *                   Rotate (Pro's slide transitions), each named.
 *
 * The lightbox is drawn as Pro's dark one (except where the scene is the theme),
 * with its arrows, so every scene reads as the same viewer. Reduced motion freezes
 * each scene on its telling frame.
 */
import { __ } from '@wordpress/i18n';
import { Icon, Names, Photo, Pointer } from './parts';
import './previews.scss';

/** The lightbox's two arrows. */
function Arrows() {
	return (
		<>
			<span className="sp-shaped-gallery-pro-preview__arrow is-prev" />
			<span className="sp-shaped-gallery-pro-preview__arrow is-next" />
		</>
	);
}

/**
 * A row of photos that slides through the viewer, one photo wide.
 *
 * @param {Object}        props
 * @param {Array<string>} props.kinds Photo kinds, in order.
 * @return {JSX.Element} Viewer.
 */
function Viewer( { kinds } ) {
	return (
		<span className="sp-shaped-gallery-pro-preview__viewer">
			<span className="sp-shaped-gallery-pro-preview__strip">
				{ kinds.map( ( kind, index ) => (
					// eslint-disable-next-line react/no-array-index-key -- a fixed drawing; `autoplay` repeats a kind.
					<Photo key={ index } kind={ kind } />
				) ) }
			</span>
		</span>
	);
}

const SCENES = {
	icon: () => (
		<>
			<span className="sp-shaped-gallery-pro-preview__row">
				{ [ 'lake', 'sunset', 'forest' ].map( ( kind ) => (
					<span key={ kind } className="sp-shaped-gallery-pro-preview__thumb">
						<Photo kind={ kind } />
						<span className="sp-shaped-gallery-pro-preview__badge">
							<Icon name="expand" size={ 10 } />
						</span>
					</span>
				) ) }
			</span>
			<Pointer />
		</>
	),
	caption: () => (
		<>
			<Viewer kinds={ [ 'lake', 'sunset' ] } />
			<span className="sp-shaped-gallery-pro-preview__text">
				<span className="sp-shaped-gallery-pro-preview__heading" />
				<span className="sp-shaped-gallery-pro-preview__line" />
			</span>
			<Arrows />
		</>
	),
	toolbar: () => (
		<>
			<Viewer kinds={ [ 'lake' ] } />
			<span className="sp-shaped-gallery-pro-preview__toolbar">
				{ [ 'zoom', 'share', 'download', 'close' ].map( ( name ) => (
					<span key={ name } className={ `sp-shaped-gallery-pro-preview__tool is-${ name }` }>
						<Icon name={ name } size={ 11 } />
					</span>
				) ) }
			</span>
			<span className="sp-shaped-gallery-pro-preview__share">
				<span />
				<span />
				<span />
			</span>
			<span className="sp-shaped-gallery-pro-preview__progress" />
			<Arrows />
			<Pointer />
		</>
	),
	thumbnails: () => (
		<>
			<Viewer kinds={ [ 'lake', 'sunset', 'forest', 'city' ] } />
			<span className="sp-shaped-gallery-pro-preview__thumbs">
				{ [ 'lake', 'sunset', 'forest', 'city' ].map( ( kind ) => (
					<span key={ kind } className="sp-shaped-gallery-pro-preview__mini">
						<Photo kind={ kind } />
					</span>
				) ) }
			</span>
			<Arrows />
			<Pointer />
		</>
	),
	theme: () => (
		<>
			<Viewer kinds={ [ 'lake' ] } />
			<span className="sp-shaped-gallery-pro-preview__switch">
				<Icon name="moon" size={ 9 } className="is-moon" />
				<Icon name="sun" size={ 9 } className="is-sun" />
				<span className="sp-shaped-gallery-pro-preview__knob" />
			</span>
			<Arrows />
		</>
	),
	autoplay: () => (
		<>
			{ /* The first photo again at the end, so the loop runs on into it. */ }
			<Viewer kinds={ [ 'lake', 'sunset', 'forest', 'lake' ] } />
			<span className="sp-shaped-gallery-pro-preview__timer" />
			<span className="sp-shaped-gallery-pro-preview__play" />
			<span className="sp-shaped-gallery-pro-preview__loop">
				<Icon name="loop" size={ 11 } />
			</span>
			<Arrows />
		</>
	),
	transition: () => (
		<>
			<span className="sp-shaped-gallery-pro-preview__viewer">
				<Photo kind="lake" className="is-a" />
				<Photo kind="sunset" className="is-b" />
			</span>
			<Arrows />
		</>
	),
};

/**
 * @param {Object} props
 * @param {string} props.scene Which option: a key of `SCENES`.
 * @return {JSX.Element} Preview.
 */
export default function LightboxPreview( { scene } ) {
	const Scene = SCENES[ scene ];

	return (
		<div className={ `sp-shaped-gallery-pro-preview is-lightbox is-${ scene }` } aria-hidden="true">
			<span className="sp-shaped-gallery-pro-preview__stage">
				<Scene />
			</span>
			{ 'transition' === scene && (
				<Names
					names={ [
						__( 'Fade', 'easy-lightbox-wp' ),
						__( 'Slide', 'easy-lightbox-wp' ),
						__( 'Zoom In-Out', 'easy-lightbox-wp' ),
						__( 'Rotate', 'easy-lightbox-wp' ),
					] }
				/>
			) }
		</div>
	);
}
