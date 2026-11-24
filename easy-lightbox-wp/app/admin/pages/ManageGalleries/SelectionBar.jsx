/**
 * Selection bar — what the toolbar card becomes while rows are ticked (§26).
 *
 * ShapedGallery Pro's bar, less its page-gallery parts. The design swaps
 * the toolbar for the actions a selection can take, in the same card at the head of
 * the table, so the buttons appear where the eye already is when a box is ticked.
 * Which actions show follows from what is ticked (`selection.js`):
 *
 * - Galleries only — Create Album, Add to Album, Duplicate and Delete. Add to Album
 *   (appending to an album that already exists) is a Pro feature (`albumBulkAdd`):
 *   it stands where Pro's menu does, as a `ProLock` that shows the capability map's
 *   upgrade card and sends nothing. The server refuses the route too (403), so the lock is
 *   presentation only. Create Album is this build's own.
 * - Any album — no album actions (an album cannot go inside one); a note says so
 *   beside Deselect Albums when galleries are ticked too.
 * - In the Trash — Restore and Delete Permanently, nothing else.
 *
 * Delete moves to the Trash where the site has one (Move to Trash), and is for good
 * where not. Clearing the selection brings the toolbar back.
 */
import { __ } from '@wordpress/i18n';
import { AlbumIcon, DuplicateIcon, RestoreIcon, TrashIcon } from '@shaped-gallery/icons';
import { ProLock } from '@shaped-gallery/components/pro';
import { FEATURE } from '@shaped-gallery/components/pro/features';
import { selectionLabel } from './selection';

/**
 * @param {Object}   props
 * @param {Object}   props.summary          `summarize()` of the selection.
 * @param {Object}   props.labels           Action value => label (`bulkActions`).
 * @param {Function} props.onBulk           Run one bulk action on the ticked posts, by value.
 * @param {Function} props.onCreateAlbum    Start a new album of the selection.
 * @param {Function} props.onDeselectAlbums Untick the albums.
 * @param {Function} props.onClear          Clear the selection.
 * @param {boolean}  props.busy             Whether a request is in flight.
 * @param {boolean}  [props.inTrash]        Whether the ticked rows are in the Trash.
 * @param {boolean}  [props.trashOn]        Whether Delete moves to the Trash on this site.
 * @return {JSX.Element} Bar.
 */
export default function SelectionBar( {
	summary,
	labels,
	onBulk,
	onCreateAlbum,
	onDeselectAlbums,
	onClear,
	busy,
	inTrash = false,
	trashOn = true,
} ) {
	const { galleries, albums, ids, canAlbum } = summary;

	if ( inTrash ) {
		return (
			<div className="sp-shaped-gallery-manage__selbar">
				<span className="sp-shaped-gallery-manage__selcount" role="status">
					{ selectionLabel( galleries, albums ) }
				</span>
				<button type="button" className="sp-shaped-gallery-manage__btn" onClick={ () => onBulk( 'restore' ) } disabled={ busy }>
					<RestoreIcon />
					{ labels.restore || __( 'Restore', 'easy-lightbox-wp' ) }
				</button>
				<button
					type="button"
					className="sp-shaped-gallery-manage__btn sp-shaped-gallery-manage__btn--danger"
					onClick={ () => onBulk( 'delete' ) }
					disabled={ busy }
				>
					<TrashIcon />
					{ labels.delete || __( 'Delete Permanently', 'easy-lightbox-wp' ) }
				</button>
				<button type="button" className="sp-shaped-gallery-manage__clear" onClick={ onClear }>
					{ __( 'Clear Selection', 'easy-lightbox-wp' ) }
				</button>
			</div>
		);
	}

	// Delete goes to the Trash where the site has one, and is for good where not.
	const removeAction = trashOn ? 'trash' : 'delete';
	const removeLabel =
		labels[ removeAction ] ||
		( trashOn ? __( 'Move to Trash', 'easy-lightbox-wp' ) : __( 'Delete', 'easy-lightbox-wp' ) );

	return (
		<div className="sp-shaped-gallery-manage__selbar">
			<span className="sp-shaped-gallery-manage__selcount" role="status">
				{ selectionLabel( galleries, albums ) }
			</span>

			{ canAlbum && (
				<>
					<button
						type="button"
						className="sp-shaped-gallery-dash-cta sp-shaped-gallery-dash-cta--primary"
						onClick={ onCreateAlbum }
						disabled={ busy }
					>
						<span className="sp-shaped-gallery-dash-cta__icon" aria-hidden="true">
							<AlbumIcon />
						</span>
						{ __( 'Create Album', 'easy-lightbox-wp' ) }
					</button>

					<span className="sp-shaped-gallery-manage__lock">
						<ProLock feature={ FEATURE.ALBUM_BULK_ADD }>
							<AlbumIcon />
							{ __( 'Add to Album', 'easy-lightbox-wp' ) }
						</ProLock>
					</span>
				</>
			) }

			<button
				type="button"
				className="sp-shaped-gallery-manage__btn"
				onClick={ () => onBulk( 'duplicate' ) }
				disabled={ busy || ! ids.length }
			>
				<DuplicateIcon />
				{ labels.duplicate || __( 'Duplicate', 'easy-lightbox-wp' ) }
			</button>
			<button
				type="button"
				className="sp-shaped-gallery-manage__btn sp-shaped-gallery-manage__btn--danger"
				onClick={ () => onBulk( removeAction ) }
				disabled={ busy || ! ids.length }
			>
				<TrashIcon />
				{ removeLabel }
			</button>

			{ galleries > 0 && albums > 0 && (
				<span className="sp-shaped-gallery-manage__selnote">
					{ __( 'Select only galleries to create an album.', 'easy-lightbox-wp' ) }{ ' ' }
					<button type="button" className="sp-shaped-gallery-manage__link" onClick={ onDeselectAlbums }>
						{ __( 'Deselect Albums', 'easy-lightbox-wp' ) }
					</button>
				</span>
			) }

			<button type="button" className="sp-shaped-gallery-manage__clear" onClick={ onClear }>
				{ __( 'Clear Selection', 'easy-lightbox-wp' ) }
			</button>
		</div>
	);
}
