/**
 * The block toolbar while one cover is selected (useAlbumTiles): that gallery's
 * tools in place of the album's. The toolbar's block icon goes back to the album
 * while it is shown ({@see useBlockIconSelectsAlbum}).
 *
 * - **Change Cover** is where Pro gives the gallery an image of the album's own; in
 *   this build the popover holds CoverUpload's locked upload zone (§26), and the
 *   cover stays the gallery's first photo.
 * - **Rename in Album** edits the cover's title in place on the canvas. The gallery
 *   keeps its own title.
 * - **Edit Gallery** opens the gallery itself, with core's Back to return here.
 *
 * The first two are the album's own choices for the gallery; only the last reaches
 * the gallery. These sit in the block toolbar rather than one drawn over the cover,
 * so there is only ever one toolbar, in the place (and the Top toolbar mode) core
 * puts it.
 */
import { BlockControls } from '@wordpress/block-editor';
import { Button, Dropdown, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { closeSmall, image, pencil } from '@wordpress/icons';
import { ShapedMarkMono } from '@shaped-gallery/icons';
import CoverUpload from './CoverUpload';
import useOpenSaved, { editUrlFor } from './navigate';
import { shownTitle } from './entries';
import useBlockIconSelectsAlbum from './useBlockIconSelectsAlbum';

/**
 * @param {Object}   props
 * @param {Object}   props.entry       The selected cover's entry.
 * @param {?Object}  props.row         Its gallery's REST row (null: deleted).
 * @param {Function} props.startRename `() => void`.
 * @param {Function} props.clear       `() => void` — back to the album.
 * @return {JSX.Element} Toolbar groups.
 */
export default function TileToolbar( { entry, row, startRename, clear } ) {
	useBlockIconSelectsAlbum( clear );
	const openSaved = useOpenSaved();

	return (
		<BlockControls group="other">
			<ToolbarGroup>
				<Dropdown
					popoverProps={ { placement: 'bottom-start', offset: 8 } }
					contentClassName="sp-shaped-album-coverpop"
					renderToggle={ ( { isOpen, onToggle } ) => (
						<ToolbarButton
							className="sp-shaped-gallery-toolbar-action"
							icon={ image }
							text={ __( 'Change Cover', 'easy-lightbox-wp' ) }
							aria-expanded={ isOpen }
							aria-haspopup="dialog"
							disabled={ ! row }
							onClick={ onToggle }
						/>
					) }
					renderContent={ ( { onClose } ) => (
						<div className="sp-shaped-album-coverpop__in" role="dialog" aria-label={ __( 'Choose cover', 'easy-lightbox-wp' ) }>
							<div className="sp-shaped-album-coverpop__hd">
								<b>
									{ sprintf(
										/* translators: %s: gallery title. */
										__( 'Cover for %s', 'easy-lightbox-wp' ),
										shownTitle( entry, row )
									) }
								</b>
								<Button size="small" icon={ closeSmall } label={ __( 'Close', 'easy-lightbox-wp' ) } onClick={ onClose } />
							</div>
							<CoverUpload />
						</div>
					) }
				/>
				<ToolbarButton
					className="sp-shaped-gallery-toolbar-action"
					icon={ pencil }
					text={ __( 'Rename in Album', 'easy-lightbox-wp' ) }
					onClick={ startRename }
				/>
			</ToolbarGroup>
			<ToolbarGroup>
				<ToolbarButton
					className="sp-shaped-gallery-toolbar-action"
					icon={ <ShapedMarkMono size={ 20 } /> }
					text={ __( 'Edit Gallery', 'easy-lightbox-wp' ) }
					disabled={ ! row }
					onClick={ () => openSaved( entry.id, row?.editUrl || editUrlFor( entry.id ) ) }
				/>
			</ToolbarGroup>
		</BlockControls>
	);
}
