/**
 * A placement of a saved gallery or album on a page (`ref`).
 *
 * The block holds nothing but the album's id. What it shows is the saved album as it
 * stands in the editor right now — including unsaved changes made through "Edit
 * Album" — and every change made here (Add Galleries, Edit Album) is an edit of the
 * saved album itself, written the way core's own editor writes a post (blocks, with
 * the content derived from them). Core then lists the album in the save panel and
 * saves it with the page; every other page that places it shows the change.
 *
 * An album placed here is edited exactly as in its own post: the same toolbar
 * (AlbumToolbar), the same cover tools (TileToolbar) and the same Inspector panels,
 * all writing to the saved album. Only the top of the sidebar differs
 * (ReferenceInfo): it names the album, and Edit Original switches the editor to the
 * album with core's own navigation (Back returns here).
 */
import { BlockControls, InspectorControls, store as blockEditorStore, useBlockProps } from '@wordpress/block-editor';
import { __unstableSerializeAndClean, parse } from '@wordpress/blocks';
import { Spinner, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { store as coreStore, useEntityRecord } from '@wordpress/core-data';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useMemo, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { pencil } from '@wordpress/icons';
import GalleryPreview from '../GalleryPreview';
import Inspector from '../Inspector';
import { useLayoutPopover } from '../ChangeLayoutPopover';
import AlbumCanvas from './AlbumCanvas';
import AlbumSetup from './AlbumSetup';
import AlbumToolbar from './AlbumToolbar';
import PlacementUnavailable from './PlacementUnavailable';
import ReferenceInfo from './ReferenceInfo';
import SampleNotice from './SampleNotice';
import useAlbumGalleries from './useAlbumGalleries';
import useAlbumModals from './useAlbumModals';
import useAlbumTiles from './useAlbumTiles';
import TileToolbar from './TileToolbar';
import useOpenSaved, { editUrlFor } from './navigate';
import { cleanEntries, demoSamples } from './entries';
import { galleryPostType, isAlbum } from './kinds';
import { GONE, READY, placementState } from './placement';

const BLOCK = 'shaped-gallery/gallery';

/**
 * The saved post's blocks as the editor currently has them.
 *
 * @param {?Object} edited Edited entity record.
 * @return {Array<Object>} Blocks.
 */
function blocksOf( edited ) {
	if ( Array.isArray( edited?.blocks ) ) {
		return edited.blocks;
	}
	const content = 'function' === typeof edited?.content ? edited.content( edited ) : edited?.content;
	return 'string' === typeof content && content ? parse( content ) : [];
}

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @param {string}   props.clientId      Block client id.
 * @param {boolean}  props.isSelected    Whether the block is selected.
 * @return {JSX.Element} Editor UI.
 */
export default function ReferenceEdit( { attributes, setAttributes, clientId, isSelected } ) {
	const ref = Number( attributes.ref );
	const { record, editedRecord, hasResolved, edit } = useEntityRecord( 'postType', galleryPostType(), ref );
	// Why the post didn't load, read from the resolver useEntityRecord ran — the same
	// selector and arguments — so a refusal is never mistaken for a deletion.
	const loadError = useSelect(
		( select ) => select( coreStore ).getResolutionError?.( 'getEntityRecord', [ 'postType', galleryPostType(), ref ] ) || null,
		[ ref ]
	);
	const { invalidateResolution } = useDispatch( coreStore );
	const { __unstableMarkNextChangeAsNotPersistent: markNotPersistent } = useDispatch( blockEditorStore );
	const registry = useRegistry();
	const openSaved = useOpenSaved();

	// Parsed once per content change, so blocks keep their client ids between renders.
	const blocks = useMemo( () => blocksOf( editedRecord ), [ editedRecord?.blocks, editedRecord?.content ] ); // eslint-disable-line react-hooks/exhaustive-deps
	const saved = useMemo( () => blocks.find( ( block ) => BLOCK === block.name ) || null, [ blocks ] );
	const savedAttributes = saved?.attributes || {};
	const album = isAlbum( savedAttributes );

	const entries = useMemo( () => ( album ? cleanEntries( savedAttributes.items ) : [] ), [ album, savedAttributes.items ] );
	const ids = useMemo( () => entries.map( ( entry ) => entry.id ), [ entries ] );
	const { rows, albumRow, loading, error: rowsError, refresh } = useAlbumGalleries( ids, ref );

	const title = String( editedRecord?.title ?? '' );

	// Reads the album as it stands at the moment of the write, not as of the last
	// render: an Inspector control may patch twice before the editor re-renders, and
	// the second patch must not drop the first.
	const writeSaved = useCallback(
		( patch ) => {
			const current = blocksOf( registry.select( coreStore ).getEditedEntityRecord( 'postType', galleryPostType(), ref ) );
			const target = current.find( ( block ) => BLOCK === block.name );
			if ( ! target ) {
				return;
			}
			const next = current.map( ( block ) =>
				block === target ? { ...block, attributes: { ...block.attributes, ...patch } } : block
			);
			edit( { blocks: next, content: ( { blocks: latest = [] } ) => __unstableSerializeAndClean( latest ) } );
		},
		[ registry, ref, edit ]
	);

	const save = useCallback( ( next ) => writeSaved( { items: cleanEntries( next ) } ), [ writeSaved ] );
	const blockRef = useRef( null );
	const { openAdd, openEdit, openReplace, modals } = useAlbumModals( { entries, rows, save, albumTitle: title, attributes: savedAttributes, blockRef } );
	const samples = useMemo( () => demoSamples( albumRow, entries, rows ), [ albumRow, entries, rows ] );
	const tiles = useAlbumTiles( { entries, rows, save, isSelected } );
	// The Change Layout panel the toolbar and the sidebar's link both open; with a
	// cover selected, the link gives the toolbar back to the album first.
	const layoutPopover = useLayoutPopover( { reveal: tiles.entry ? tiles.clear : null } );

	// The placement shows the album's width: alignment is the album's setting (the
	// front end renders the album's own block), so the canvas mirrors it rather than
	// offering a control that would not reach the page.
	const albumAlign = saved ? savedAttributes.align ?? 'wide' : null;
	const lastAlign = useRef( null );
	useEffect( () => {
		if ( null !== albumAlign && albumAlign !== attributes.align && lastAlign.current !== albumAlign ) {
			lastAlign.current = albumAlign;
			markNotPersistent();
			setAttributes( { align: albumAlign } );
		}
	}, [ albumAlign, attributes.align, setAttributes, markNotPersistent ] );

	const blockProps = useBlockProps( { ref: blockRef, className: 'shaped-gallery-block-editor sp-shaped-album-editor sp-shaped-album-reference' } );

	const place = ( id ) => setAttributes( { ref: Number( id ) } );

	if ( ! hasResolved ) {
		return (
			<div { ...blockProps }>
				<div className="sp-shaped-album-loading">
					<Spinner />
				</div>
			</div>
		);
	}

	const state = placementState( { record, saved, error: loadError } );

	// The post is gone — and with it any way to tell a gallery from an album, so
	// AlbumSetup says "gallery or album": offer what a fresh Album block does (a new
	// album named after the page, or another saved one) and Remove Block.
	if ( GONE === state ) {
		return <AlbumSetup clientId={ clientId } missing />;
	}

	// It exists, but this user may not open it, or it didn't load: say which, and
	// offer nothing that would replace it.
	if ( READY !== state ) {
		return (
			<PlacementUnavailable
				state={ state }
				error={ loadError }
				onRetry={ () => invalidateResolution( 'getEntityRecord', [ 'postType', galleryPostType(), ref ] ) }
			/>
		);
	}

	const openOriginal = () => openSaved( ref, editUrlFor( ref ) );
	const info = (
		<ReferenceInfo
			postId={ ref }
			album={ album }
			onOpen={ openOriginal }
			onPlace={ album ? place : null }
		/>
	);

	const status = String( editedRecord?.status || record.status || '' );
	// Named for what the placement shows: a placement of a gallery is not an album.
	const statusNotice = (
		album
			? {
				trash: __( 'This album is in the trash. Visitors see nothing here.', 'easy-lightbox-wp' ),
				draft: __( 'This album is a draft. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				pending: __( 'This album is pending review. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				future: __( 'This album is scheduled. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				private: __( 'This album is private. Visitors see nothing here.', 'easy-lightbox-wp' ),
			}
			: {
				trash: __( 'This gallery is in the trash. Visitors see nothing here.', 'easy-lightbox-wp' ),
				draft: __( 'This gallery is a draft. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				pending: __( 'This gallery is pending review. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				future: __( 'This gallery is scheduled. Visitors see nothing here until it is published.', 'easy-lightbox-wp' ),
				private: __( 'This gallery is private. Visitors see nothing here.', 'easy-lightbox-wp' ),
			}
	)[ status ];

	return (
		<div { ...blockProps }>
			{ /* Align, OFF for a placement: it is the album's setting (see above). The
			     marker is the same one the layout picker uses (editor.scss). */ }
			<BlockControls group="block">
				<span className="sp-shaped-gallery-align-suppressor" />
			</BlockControls>
			{ album && tiles.entry && <TileToolbar { ...tiles } /> }
			{ album && ! tiles.entry && (
				<AlbumToolbar
					layout={ savedAttributes.layout }
					hasEntries={ entries.length > 0 }
					setAttributes={ writeSaved }
					openAdd={ openAdd }
					openEdit={ openEdit }
					layoutPopover={ layoutPopover }
				/>
			) }
			{ ! album && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							className="sp-shaped-gallery-toolbar-action"
							icon={ pencil }
							text={ __( 'Edit Gallery', 'easy-lightbox-wp' ) }
							onClick={ openOriginal }
						/>
					</ToolbarGroup>
				</BlockControls>
			) }

			{ /* An album gets every panel its own post has, writing to the saved album. A
			     reusable gallery's panels stay in its own editor for now (Edit Gallery). */ }
			{ album ? (
				<Inspector
					attributes={ savedAttributes }
					setAttributes={ writeSaved }
					info={ info }
					layoutPopover={ layoutPopover }
				/>
			) : (
				<InspectorControls>{ info }</InspectorControls>
			) }

			{ statusNotice && <p className="sp-shaped-album-status">{ statusNotice }</p> }

			{ album && <SampleNotice samples={ samples } onReplace={ () => openReplace( samples ) } /> }

			{ album ? (
				<AlbumCanvas
					attributes={ savedAttributes }
					entries={ entries }
					rows={ rows }
					loading={ loading }
					error={ rowsError }
					onRetry={ refresh }
					onAdd={ openAdd }
					tiles={ tiles }
				/>
			) : (
				<GalleryPreview attributes={ savedAttributes } />
			) }

			{ modals }
		</div>
	);
}
