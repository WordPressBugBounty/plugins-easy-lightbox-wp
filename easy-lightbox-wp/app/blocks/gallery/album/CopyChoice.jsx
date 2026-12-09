/**
 * Where a change goes, asked when it is made: the saved album, or a copy for this
 * page.
 *
 * On a page that isn't the album's home (`home.js`) the placement shows the album
 * without its settings, but keeps the album's tools — Change Layout, Add Galleries,
 * Edit Album — where a user looks for them. Using one asks this first, so the
 * choice is made knowing what it reaches:
 *
 * - Edit Original opens the album itself; every page that shows it changes — the
 *   right answer for a new gallery the album should show everywhere.
 * - Make a Copy gives this page an album of its own, with the same name, galleries
 *   and settings, and the change goes to the copy; the other pages keep the
 *   original — the right answer for "two columns, here only".
 *
 * A copy is never made as a side effect of a tool: it is a second album that from
 * then on drifts from the first, and a user who meant to change the album
 * everywhere would find the other pages unchanged with nothing saying why.
 *
 * A dialog of one question: the title asks it, one sentence says what each answer
 * does, and the two answers are plain buttons. Make a Copy is the primary one: it
 * finishes the change on the page the user is working on; Edit Original leaves the
 * page for the album.
 *
 * ShapedGallery Pro's dialog, less its line naming the other pages that show the
 * album: that comes from the usage lookup (`GET /galleries/usage`), which this
 * build does not have.
 */
import { Button, Modal, Notice } from '@wordpress/components';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';

/**
 * @param {Object}   props
 * @param {string}   props.name    The album's name, as stored.
 * @param {boolean}  props.busy    The copy is being made.
 * @param {string}   props.error   Why the last copy failed ('' for none).
 * @param {Function} props.onEdit  Edit the saved album (opens it).
 * @param {Function} props.onCopy  Make a copy for this page, then make the change there.
 * @param {Function} props.onClose Leave the album as it is.
 * @return {JSX.Element} Dialog.
 */
export default function CopyChoice( { name, busy, error, onEdit, onCopy, onClose } ) {
	const album = decodeEntities( String( name || '' ) ).trim() || __( 'Untitled Album', 'easy-lightbox-wp' );

	return (
		<Modal
			title={ sprintf(
				/* translators: %s: the album's name. */
				__( 'Change “%s”?', 'easy-lightbox-wp' ),
				album
			) }
			// Not while the copy is being made: the block would switch to it after the
			// dialog had said nothing happened.
			onRequestClose={ busy ? () => {} : onClose }
			isDismissible={ ! busy }
			className="sp-shaped-album-scope"
			overlayClassName="sp-shaped-album-scope__overlay"
		>
			<p className="sp-shaped-album-scope__text">
				{ __( 'This album is shared. Edit the original to update it on every page that shows it, or make a copy to change it on this page only.', 'easy-lightbox-wp' ) }
			</p>

			{ error && (
				<Notice className="sp-shaped-album-scope__error" status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }

			<div className="sp-shaped-album-scope__actions">
				<Button __next40pxDefaultSize variant="secondary" onClick={ onEdit } disabled={ busy } accessibleWhenDisabled>
					{ __( 'Edit Original', 'easy-lightbox-wp' ) }
				</Button>
				<Button __next40pxDefaultSize variant="primary" onClick={ onCopy } isBusy={ busy } disabled={ busy } accessibleWhenDisabled>
					{ __( 'Make a Copy', 'easy-lightbox-wp' ) }
				</Button>
			</div>
		</Modal>
	);
}
