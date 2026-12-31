/**
 * An Album just inserted on a page — not yet any album.
 *
 * Every album is a saved album, so this block becomes a placement of one: either an
 * existing album ("Use a Saved Album"), or a new one made from the galleries picked
 * in Add Galleries. The new album is saved first and the block replaced only once it
 * exists, so a failure leaves the page as it was and the window open with Retry.
 *
 * The new album is made in THIS block's design. Usually that is the Album
 * variation's starting attributes, i.e. the album defaults; after the Ready Patterns
 * library's "Use style" it is an Album Demo's design. Either way the block's own
 * attributes go to Create Album as its `style` (cleaned on the server by
 * `AlbumStyle`), so what the setup showed is what the album becomes.
 *
 * It is also what a placement of a deleted post offers (`missing`): the same two
 * ways forward — a new album, or another saved one — plus Remove Block, under a
 * heading that says what happened. Offering only "another saved one" there left no
 * way to make the album the user came to make. The heading says "gallery or album":
 * a post that is gone can no longer tell which it was, and a placement of a deleted
 * gallery was told its album had been deleted.
 *
 * A new Album opens on the layout picker first, as a new Gallery does (`edit.jsx`):
 * the same `LayoutPicker`, offering what the album's Change Layout offers
 * (`albumLayoutPicker()`: Grid and Masonry, and Pro's album layouts as
 * upgrade cards, drawn as the gallery picker's Pro presets are, which apply
 * nothing). Apply writes the layout the way Change Layout does and goes straight on
 * to Add Galleries; closing that leaves this placeholder, where a saved album can be
 * chosen instead. An Album Demo's "Use style" already carries its layout and skips
 * the picker; a deleted placement never shows it (`setupLayout.js`).
 *
 * The new album is named in Add Galleries' Album Details. Left empty, the field
 * shows the name the album gets from the page ("Summer album", else "Untitled
 * Album"), and the album keeps up with the page's title as before. A name typed
 * there is the album's own: it is sent as `ownName`, and the page never renames it
 * (`Core\AlbumNaming::settle_new()`). The typed name lives here, not in the
 * window, so closing Add Galleries and coming back keeps it.
 */
import { BlockControls, store as blockEditorStore, useBlockProps } from '@wordpress/block-editor';
import { createBlock } from '@wordpress/blocks';
import { Placeholder } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { AlbumMark } from '@shaped-gallery/icons';
import AddGalleriesModal from './AddGalleriesModal';
import AlbumPicker from './AlbumPicker';
import { createAlbum } from './api';
import LayoutPicker from '@shaped-gallery/picker';
import { albumDefaults, isAlbum } from './kinds';
import { albumLayoutPicker } from './layoutPicker';
import { nameAfterTitle, newAlbumName } from './naming';
import { opensOnPicker, settleLayout } from './setupLayout';

const BLOCK = 'shaped-gallery/gallery';

/**
 * @param {Object}  props
 * @param {string}  props.clientId  Block client id.
 * @param {boolean} [props.missing] Whether the block placed an album that is gone.
 * @return {JSX.Element} Placeholder.
 */
export default function AlbumSetup( { clientId, missing = false } ) {
	const [ adding, setAdding ] = useState( false );
	const [ choosing, setChoosing ] = useState( () => opensOnPicker( clientId, missing ) );
	const [ typedName, setTypedName ] = useState( '' );
	const { replaceBlocks, removeBlock, updateBlockAttributes } = useDispatch( blockEditorStore );
	// As it reads: the editor holds "Nature & Wildlife" as "Nature &amp; Wildlife",
	// and the album's name is shown as plain text (the server's AlbumNaming::plain()).
	const pageTitle = useSelect(
		( select ) => decodeEntities( String( select( 'core/editor' )?.getEditedPostAttribute?.( 'title' ) || '' ) ).trim(),
		[]
	);
	// The post the name comes from. The server renames the album after it each time
	// it is saved with a title, so an album made before the title was typed does not
	// stay "Untitled Album". A template's id is a string: not a post, so none.
	const pageId = useSelect( ( select ) => select( 'core/editor' )?.getCurrentPostId?.(), [] );
	const attributes = useSelect( ( select ) => select( blockEditorStore ).getBlockAttributes( clientId ) || {}, [ clientId ] );

	// The design the new album is made in. A missing placement is a `ref` block with
	// no design of its own, so it starts from the album defaults as before.
	const style = ! missing && isAlbum( attributes ) ? attributes : null;
	const layout = style?.layout || albumDefaults().layout;
	const columns = Number( ( style || albumDefaults() ).columns?.desktop ) || 3;

	const blockProps = useBlockProps( { className: 'shaped-gallery-block-editor sp-shaped-album-editor' } );

	// The placement stores nothing but the album id: every setting is the album's.
	const place = ( id ) => replaceBlocks( clientId, createBlock( BLOCK, { ref: Number( id ) } ) );

	// Named after the page — as typed when the title already says "Album".
	const albumTitle =
		nameAfterTitle(
			pageTitle,
			/* translators: %s: the page title. */
			__( '%s album', 'easy-lightbox-wp' )
		) || __( 'Untitled Album', 'easy-lightbox-wp' );
	const { title, own } = newAlbumName( typedName, albumTitle );

	if ( choosing ) {
		// What the album's Change Layout offers and writes; then on to the galleries,
		// as a Gallery goes on to its media.
		const picker = albumLayoutPicker( layout, ( patch ) => updateBlockAttributes( clientId, patch ) );
		const applyLayout = ( next ) => {
			picker.onApply( next );
			settleLayout( clientId );
			setChoosing( false );
			setAdding( true );
		};

		return (
			<div { ...blockProps }>
				{ /* Align, off while the picker owns the canvas: see edit.jsx. */ }
				<BlockControls group="block">
					<span className="sp-shaped-gallery-align-suppressor" />
				</BlockControls>
				<LayoutPicker
					value={ picker.value }
					layouts={ picker.layouts }
					locks={ picker.locks }
					title={ __( 'Album', 'easy-lightbox-wp' ) }
					mark={ <AlbumMark size={ 40 } /> }
					subtitle={ __( 'Choose a layout to start building your album', 'easy-lightbox-wp' ) }
					onApply={ applyLayout }
				/>
			</div>
		);
	}

	const add = ( ids ) =>
		createAlbum( {
			title,
			galleries: ids,
			style,
			namedFor: 'number' === typeof pageId ? pageId : 0,
			ownName: own,
		} ).then( ( response ) => {
			if ( ! Number( response?.id ) ) {
				// No "Nothing was changed": Add Galleries may already have saved galleries
				// for it, and says which along with this.
				throw new Error( __( 'The album could not be created.', 'easy-lightbox-wp' ) );
			}
			place( response.id );
		} );

	return (
		<div { ...blockProps }>
			<Placeholder
				icon={ <AlbumMark size={ 24 } /> }
				label={ missing ? __( 'Saved gallery or album not found', 'easy-lightbox-wp' ) : __( 'Album', 'easy-lightbox-wp' ) }
				instructions={
					missing
						? __(
							'The saved gallery or album this block showed has been deleted. Visitors see nothing here. Add galleries to make a new album, choose a saved album, or remove the block.',
							'easy-lightbox-wp'
						)
						: __( 'Add galleries to build a new album, or use one you’ve already made.', 'easy-lightbox-wp' )
				}
			>
				<div className="sp-shaped-album-setup__actions">
					<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary" onClick={ () => setAdding( true ) }>
						{ __( 'Add Galleries', 'easy-lightbox-wp' ) }
					</button>
					<AlbumPicker label={ missing ? __( 'Choose Another Album', 'easy-lightbox-wp' ) : undefined } onSelect={ place } />
					{ missing && (
						<button type="button" className="sp-shaped-gallery-btn" onClick={ () => removeBlock( clientId ) }>
							{ __( 'Remove Block', 'easy-lightbox-wp' ) }
						</button>
					) }
				</div>
			</Placeholder>

			{ adding && (
				<AddGalleriesModal
					albumTitle={ title }
					nameField={ { value: typedName, placeholder: albumTitle, onChange: setTypedName } }
					albumLayout={ layout }
					albumColumns={ columns }
					onAdd={ add }
					onClose={ () => setAdding( false ) }
				/>
			) }
		</div>
	);
}
