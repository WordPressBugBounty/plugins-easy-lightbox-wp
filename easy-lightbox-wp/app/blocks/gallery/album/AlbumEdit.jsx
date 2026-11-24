/**
 * An album edited in its own saved post (Galleries & Albums → an album, or the
 * page editor after "Edit Album" switched to it).
 *
 * The album's entries are this block's `items`; Add Galleries, Edit Album and the
 * selected cover's tools write them through `setAttributes`, so they save with the
 * post and undo like any edit.
 */
import { useBlockProps } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useCallback, useMemo, useRef } from '@wordpress/element';
import { useUniqueId } from '@shaped-gallery/hooks';
import Inspector from '../Inspector';
import { useLayoutPopover } from '../ChangeLayoutPopover';
import AlbumCanvas from './AlbumCanvas';
import AlbumToolbar from './AlbumToolbar';
import useAlbumGalleries from './useAlbumGalleries';
import useAlbumModals from './useAlbumModals';
import useAlbumTiles from './useAlbumTiles';
import TileToolbar from './TileToolbar';
import ReturnBar from './ReturnBar';
import SampleNotice from './SampleNotice';
import { cleanEntries, demoSamples } from './entries';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @param {string}   props.clientId      Block client id.
 * @param {boolean}  props.isSelected    Whether the block is selected.
 * @return {JSX.Element} Editor UI.
 */
export default function AlbumEdit( { attributes, setAttributes, clientId, isSelected } ) {
	useUniqueId( { uniqueId: attributes.uniqueId, clientId, setAttr: setAttributes } );

	const entries = useMemo( () => cleanEntries( attributes.items ), [ attributes.items ] );
	const ids = useMemo( () => entries.map( ( entry ) => entry.id ), [ entries ] );
	// The album's own row comes with its galleries': it says whether a demo's Insert made it.
	const postId = useSelect( ( select ) => Number( select( 'core/editor' )?.getCurrentPostId?.() || 0 ), [] );
	const { rows, albumRow, loading, error, refresh } = useAlbumGalleries( ids, postId );

	const albumTitle = useSelect(
		( select ) => String( select( 'core/editor' )?.getEditedPostAttribute?.( 'title' ) || '' ),
		[]
	);

	const save = useCallback( ( next ) => setAttributes( { items: cleanEntries( next ) } ), [ setAttributes ] );
	const blockRef = useRef( null );
	const { openAdd, openEdit, openReplace, modals } = useAlbumModals( { entries, rows, save, albumTitle, attributes, blockRef } );
	const samples = useMemo( () => demoSamples( albumRow, entries, rows ), [ albumRow, entries, rows ] );
	const tiles = useAlbumTiles( { entries, rows, save, isSelected } );
	// The Change Layout panel the toolbar and the sidebar's link both open; with a
	// cover selected, the link gives the toolbar back to the album first.
	const layoutPopover = useLayoutPopover( { reveal: tiles.entry ? tiles.clear : null } );

	const blockProps = useBlockProps( { ref: blockRef, className: 'shaped-gallery-block-editor sp-shaped-album-editor' } );

	return (
		<div { ...blockProps }>
			{ tiles.entry ? (
				<TileToolbar { ...tiles } />
			) : (
				<AlbumToolbar
					layout={ attributes.layout }
					hasEntries={ entries.length > 0 }
					setAttributes={ setAttributes }
					openAdd={ openAdd }
					openEdit={ openEdit }
					layoutPopover={ layoutPopover }
				/>
			) }

			<Inspector attributes={ attributes } setAttributes={ setAttributes } layoutPopover={ layoutPopover } />

			<ReturnBar kind="album" />

			<SampleNotice samples={ samples } onReplace={ () => openReplace( samples ) } />

			<AlbumCanvas
				attributes={ attributes }
				entries={ entries }
				rows={ rows }
				loading={ loading }
				error={ error }
				onRetry={ refresh }
				onAdd={ openAdd }
				tiles={ tiles }
			/>

			{ modals }
		</div>
	);
}
