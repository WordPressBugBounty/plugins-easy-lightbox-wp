/**
 * The way back from a gallery or album opened in place (navigate.js), drawn above it.
 *
 * Core's in-editor navigation puts its Back button in the header's document bar,
 * which other plugins' header buttons can squeeze out of sight — then nothing on
 * screen leads back to the album or page the user came from. So the post opened this
 * way says what is being edited, right above it, with a short way back. The button is
 * core's own Back (`onNavigateToPreviousEntityRecord`), so unsaved changes on both
 * sides are kept exactly as core keeps them.
 *
 * Shown only on the gallery post type, and only while core has somewhere to go back
 * to; a gallery block on any other screen never shows it.
 */
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, arrowLeft, info } from '@wordpress/icons';
import { isGalleryPostType, useCurrentPost } from '../panels/GalleryInfo';
import { cameFrom } from './navigate';

/**
 * "Back to Album", "Back to Page"… — the kind of post the user came from, not its
 * title, so the button stays short.
 *
 * @param {?Object} from     `cameFrom()` result.
 * @param {?Object} typeInfo That post type's record (labels).
 * @return {string} Label.
 */
function backLabel( from, typeInfo ) {
	if ( ! from ) {
		return __( 'Back', 'easy-lightbox-wp' );
	}
	// Only an album opens a gallery in place from the gallery post type.
	if ( isGalleryPostType( from.postType ) ) {
		return __( 'Back to Album', 'easy-lightbox-wp' );
	}
	const name = typeInfo?.labels?.singular_name;
	return name
		? sprintf(
			/* translators: %s: post type name, e.g. "Page". */
			__( 'Back to %s', 'easy-lightbox-wp' ),
			name
		)
		: __( 'Back', 'easy-lightbox-wp' );
}

/**
 * @param {Object} props
 * @param {string} props.kind 'gallery' | 'album' — what is being edited.
 * @return {?JSX.Element} Bar, or null when there is no way back to offer.
 */
export default function ReturnBar( { kind } ) {
	const { postId, postType } = useCurrentPost();
	const from = cameFrom( postId );

	const { goBack, title, typeInfo } = useSelect(
		( select ) => {
			const editor = select( 'core/editor' );
			return {
				goBack: editor?.getEditorSettings?.()?.onNavigateToPreviousEntityRecord,
				title: String( editor?.getEditedPostAttribute?.( 'title' ) || '' ).trim(),
				typeInfo: from ? select( coreStore ).getPostType( from.postType ) : null,
			};
		},
		[ from ]
	);

	if ( 'function' !== typeof goBack || ! isGalleryPostType( postType ) ) {
		return null;
	}

	const name = title || ( 'album' === kind ? __( 'this album', 'easy-lightbox-wp' ) : __( 'this gallery', 'easy-lightbox-wp' ) );
	const message =
		'album' === kind
			? sprintf(
				/* translators: %s: album title. */
				__( 'You’re editing the album “%s” itself. Every page that shows it updates when you save.', 'easy-lightbox-wp' ),
				name
			)
			: sprintf(
				/* translators: %s: gallery title. */
				__( 'You’re editing the gallery “%s” itself. Changes show wherever it’s used.', 'easy-lightbox-wp' ),
				name
			);

	return (
		<div className="sp-shaped-gallery-return" role="note">
			<Icon className="sp-shaped-gallery-return__icon" icon={ info } size={ 20 } />
			<span className="sp-shaped-gallery-return__text">{ message }</span>
			<button type="button" className="sp-shaped-gallery-return__back" onClick={ () => goBack() }>
				<Icon icon={ arrowLeft } size={ 18 } />
				{ backLabel( from, typeInfo ) }
			</button>
		</div>
	);
}
