/**
 * The album's cover control for one gallery — in this build, locked (§26,
 * `albumCoverImage`).
 *
 * ShapedGallery Pro lets an album give each gallery an image of its own, uploaded
 * or dropped here; without one the cover is the gallery's first photo. Free albums
 * always use the first photo, so the upload zone is drawn where Pro's is — the same
 * place in the Change Cover popover and in Edit Album's Gallery Details, with Pro's
 * wording — as a `ProLock`: focusable, a PRO pill, and the map's upgrade card on
 * hover, focus or click. It uploads nothing, offers no drop target and writes
 * nothing.
 *
 * An image Pro already chose for a gallery is not shown or touched: the page draws
 * the first photo in its place ({@see ProFeatures::clamp()} on the server,
 * `clampAttributes()` here) and the entry keeps its `coverImage` as stored, so a
 * site back on Pro finds its covers as they were.
 */
import { __ } from '@wordpress/i18n';
import { Icon, upload } from '@wordpress/icons';
import { ProLock } from '@shaped-gallery/components/pro';
import { FEATURE } from '@shaped-gallery/components/pro/features';

/**
 * @return {JSX.Element} Section.
 */
export default function CoverUpload() {
	return (
		<div className="sp-shaped-album-upload is-locked">
			<ProLock feature={ FEATURE.ALBUM_COVER_IMAGE } className="sp-shaped-album-upload__drop">
				<Icon icon={ upload } size={ 20 } />
				<span>
					<b>{ __( 'Upload an image', 'easy-lightbox-wp' ) }</b>
					<small>{ __( 'or drop one here', 'easy-lightbox-wp' ) }</small>
				</span>
			</ProLock>
			<p className="sp-shaped-album-upload__note">
				{ __( 'The gallery’s first photo is the cover until you upload one.', 'easy-lightbox-wp' ) }
			</p>
		</div>
	);
}
