/**
 * The top of a placement's Settings sidebar — the saved post it shows.
 *
 * Takes GalleryInfo's place under core's block card (Inspector's `info`), with the
 * same docs link and shortcode, plus what only a placement needs: a word that every
 * edit here reaches each page that shows it, and the ways to the post itself — Edit
 * Original, and for an album, Replace Album.
 */
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { ShortcodeField } from '@shaped-gallery/components';
import { payload, shortcodeFor } from '../panels/GalleryInfo';
import AlbumPicker from './AlbumPicker';

/**
 * @param {Object}    props
 * @param {number}    props.postId    The saved gallery or album's post id.
 * @param {boolean}   props.album     Whether that post is an album.
 * @param {Function}  props.onOpen    Open the post in its own editor.
 * @param {?Function} [props.onPlace] `( id ) => void`: show another album here.
 * @return {JSX.Element} Section.
 */
export default function ReferenceInfo( { postId, album, onOpen, onPlace = null } ) {
	const { docsUrl, manageUrl } = payload();

	return (
		<div className="sp-shaped-gallery-info sp-shaped-album-refinfo">
			{ docsUrl && (
				<a className="sp-shaped-gallery-info__docs" href={ docsUrl } target="_blank" rel="noreferrer noopener">
					{ __( 'Documentation', 'easy-lightbox-wp' ) }
				</a>
			) }

			<p className="sp-shaped-gallery-info__hint">
				{ album
					? __( 'This block shows a reusable album. Changes made here change it on every page that shows it, and save with this page.', 'easy-lightbox-wp' )
					: __( 'This block shows a reusable gallery. Changes made here change it on every page that shows it, and save with this page.', 'easy-lightbox-wp' ) }
			</p>

			<p className="sp-shaped-gallery-info__hint">
				{ manageUrl
					? createInterpolateElement(
						__( 'You can use this shortcode anywhere and manage it from <a>Galleries & Albums</a>.', 'easy-lightbox-wp' ),
						// eslint-disable-next-line jsx-a11y/anchor-has-content
						{ a: <a href={ manageUrl } /> }
					)
					: __( 'You can use this shortcode anywhere.', 'easy-lightbox-wp' ) }
			</p>
			<ShortcodeField
				value={ shortcodeFor( postId ) }
				label={ album
					? sprintf(
						/* translators: %d: album id. */
						__( 'Shortcode for album %d', 'easy-lightbox-wp' ),
						postId
					)
					: sprintf(
						/* translators: %d: gallery id. */
						__( 'Shortcode for gallery %d', 'easy-lightbox-wp' ),
						postId
					) }
				copyLabel={ __( 'Copy shortcode', 'easy-lightbox-wp' ) }
				copiedLabel={ __( 'Copied', 'easy-lightbox-wp' ) }
			/>

			<div className="sp-shaped-album-setup__actions">
				<Button variant="secondary" size="compact" onClick={ onOpen }>
					{ __( 'Edit Original', 'easy-lightbox-wp' ) }
				</Button>
				{ onPlace && <AlbumPicker label={ __( 'Replace Album', 'easy-lightbox-wp' ) } exclude={ postId } onSelect={ onPlace } /> }
			</div>
		</div>
	);
}
