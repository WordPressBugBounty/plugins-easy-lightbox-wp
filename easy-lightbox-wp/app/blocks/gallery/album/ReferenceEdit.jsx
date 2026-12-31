/**
 * A placement of a saved gallery or album on a page (`ref`).
 *
 * The block holds nothing but the album's id. What it shows is the saved album as it
 * stands in the editor right now — including unsaved changes made through "Edit
 * Album" — and every change made here (Add Galleries, Edit Album, a setting, the
 * album's name) is a change to the saved album itself, the content written from its
 * blocks the way core's own editor writes a post.
 *
 * On a page, that change is an edit of the PAGE (`pendingAlbums.js`): the page is
 * what is unsaved, its own Save draft / Publish / Update saves the album with it
 * (`Rest\AlbumEdits`), and its notices are the page's ("Draft saved.", "Page
 * updated."), as for any block's settings. Written as an edit of the album post,
 * core counted it as a second thing to save — the draft's Publish button turned
 * into "Save" and saving said "Site updated.". Where the post being edited cannot
 * carry the change (a site template), it stays an edit of the album post, saved
 * from core's save panel as before. Either way every page that places the album
 * shows the change once it is saved.
 *
 * On its home — the page it was made on (`home.js`) — an album placed here is
 * edited exactly as in its own post: the same toolbar (AlbumToolbar), the same
 * cover tools (TileToolbar) and the same Inspector panels, all writing to the saved
 * album. Only the top of the sidebar differs (ReferenceInfo), and Album Settings
 * opens with the album's name, which the album's own editor keeps in core's title
 * field. After a save, useAlbumSync brings the editor's copy of the album up to
 * date, a name the page's title gave it (`Core\AlbumNaming`) included.
 *
 * On any other page the album is shown without its settings: the panels looked
 * like this block's own and changed every page that shows the album. Its tools stay
 * where a user looks for them, but each first asks where the change goes
 * (CopyChoice): to the saved album — Edit Original, which switches the editor to the
 * album with core's own navigation (Back returns here) — or to a copy of it for
 * this page, which then becomes the copy's home: the block switches to the copy and
 * the change is made there, with every panel. The sidebar offers both too, with
 * Replace Album to show another album. The placement reads the album again when the
 * user comes back to the tab (useCatchUpOnReturn).
 */
import { BlockControls, InspectorControls, store as blockEditorStore, useBlockProps } from '@wordpress/block-editor';
import { __unstableSerializeAndClean, parse } from '@wordpress/blocks';
import { Spinner, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { store as coreStore, useEntityRecord } from '@wordpress/core-data';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import { pencil } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import GalleryPreview from '../GalleryPreview';
import Inspector from '../Inspector';
import { useLayoutPopover } from '../ChangeLayoutPopover';
import AlbumCanvas from './AlbumCanvas';
import AlbumSetup from './AlbumSetup';
import AlbumToolbar from './AlbumToolbar';
import CopyChoice from './CopyChoice';
import PlacementUnavailable from './PlacementUnavailable';
import ReferenceInfo from './ReferenceInfo';
import SampleNotice from './SampleNotice';
import useAlbumGalleries from './useAlbumGalleries';
import useAlbumModals from './useAlbumModals';
import useAlbumTiles from './useAlbumTiles';
import useAlbumSync, { useCatchUpOnReturn } from './useAlbumSync';
import TileToolbar from './TileToolbar';
import { FIELD, carriesAlbumEdits, newerVersion, withAlbumChange, withChange } from './pendingAlbums';
import useOpenSaved, { editUrlFor } from './navigate';
import { copyAlbumForPage } from './api';
import { cleanEntries, demoSamples } from './entries';
import { HOME_FIELD, editsHere, isHome } from './home';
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

	// Whether the post being edited carries this album's changes (a page, a post, a
	// synced pattern), and the change it holds for it: pending, or what its last save
	// handed back.
	const viaPage = useSelect(
		( select ) => carriesAlbumEdits( select( 'core/editor' )?.getCurrentPostType?.(), window.shaped_gallery_data?.albumHostTypes ),
		[]
	);
	const change = useSelect(
		( select ) => ( viaPage ? select( 'core/editor' ).getEditedPostAttribute( FIELD )?.[ ref ] ?? null : null ),
		[ viaPage, ref ]
	);
	const postId = useSelect( ( select ) => select( 'core/editor' )?.getCurrentPostId?.() ?? null, [] );
	const shown = useMemo( () => withChange( editedRecord, change ), [ editedRecord, change ] );
	useAlbumSync( ref, change );

	// Parsed once per content change, so blocks keep their client ids between renders.
	const blocks = useMemo( () => blocksOf( shown ), [ shown?.blocks, shown?.content ] ); // eslint-disable-line react-hooks/exhaustive-deps
	const saved = useMemo( () => blocks.find( ( block ) => BLOCK === block.name ) || null, [ blocks ] );
	const savedAttributes = saved?.attributes || {};
	const album = isAlbum( savedAttributes );

	const entries = useMemo( () => ( album ? cleanEntries( savedAttributes.items ) : [] ), [ album, savedAttributes.items ] );
	const ids = useMemo( () => entries.map( ( entry ) => entry.id ), [ entries ] );
	const { rows, albumRow, loading, error: rowsError, refresh } = useAlbumGalleries( ids, ref );

	// Whether this page edits the album, or only shows it — and whether it owns it,
	// the album having been made here (home.js).
	const editable = editsHere( { album, home: record?.[ HOME_FIELD ], postId, carries: viaPage } );
	const owned = album && isHome( { home: record?.[ HOME_FIELD ], postId } );
	useCatchUpOnReturn( ref, ! editable, album ? refresh : null );

	const title = String( shown?.title ?? '' );

	// One change to the saved album: onto the page that carries it, or else onto
	// the album post (see the file comment).
	const editAlbum = useCallback(
		( patch ) => {
			const editor = registry.select( 'core/editor' );
			const known = editor.getEditedPostAttribute( FIELD )?.[ ref ];
			const loaded = registry.select( coreStore ).getEntityRecord( 'postType', galleryPostType(), ref );
			registry.dispatch( 'core/editor' ).editPost( {
				[ FIELD ]: withAlbumChange( editor.getPostEdits()?.[ FIELD ], ref, patch, newerVersion( known?.modified_gmt, loaded?.modified_gmt ) ),
			} );
		},
		[ registry, ref ]
	);

	// Reads the album as it stands at the moment of the write, not as of the last
	// render: an Inspector control may patch twice before the editor re-renders, and
	// the second patch must not drop the first.
	const writeSaved = useCallback(
		( patch ) => {
			const edited = registry.select( coreStore ).getEditedEntityRecord( 'postType', galleryPostType(), ref );
			const current = blocksOf(
				viaPage ? withChange( edited, registry.select( 'core/editor' ).getEditedPostAttribute( FIELD )?.[ ref ] ) : edited
			);
			const target = current.find( ( block ) => BLOCK === block.name );
			if ( ! target ) {
				return;
			}
			const next = current.map( ( block ) =>
				block === target ? { ...block, attributes: { ...block.attributes, ...patch } } : block
			);
			if ( viaPage ) {
				editAlbum( { content: __unstableSerializeAndClean( next ) } );
				return;
			}
			edit( { blocks: next, content: ( { blocks: latest = [] } ) => __unstableSerializeAndClean( latest ) } );
		},
		[ registry, ref, edit, viaPage, editAlbum ]
	);

	const save = useCallback( ( next ) => writeSaved( { items: cleanEntries( next ) } ), [ writeSaved ] );
	const blockRef = useRef( null );
	// The album's name is its post title, edited like everything else here — from
	// Edit Album's Album Details, and only where this page edits the album.
	const rename = useCallback( ( next ) => ( viaPage ? editAlbum( { title: next } ) : edit( { title: next } ) ), [ viaPage, editAlbum, edit ] );
	const { openAdd, openEdit, openReplace, modals } = useAlbumModals( {
		entries,
		rows,
		save,
		albumTitle: title,
		rename: editable ? rename : null,
		attributes: savedAttributes,
		blockRef,
	} );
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

	// A copy for this page (CopyChoice). Only for a user who may make one — the
	// payload's `manage_options` read, what `POST /galleries/{id}/duplicate` needs —
	// and from a post with an id to be the copy's home.
	const page = Number( postId );
	const mayCopy = album && ! editable && !! window.shaped_gallery_data?.canImportAlbums && Number.isInteger( page ) && page > 0;
	// The change asked for, waiting on where it goes — `{ type: 'add' | 'edit' |
	// 'patch', patch? }` — and, once a copy is made, the copy it is to be made on.
	const [ asking, setAsking ] = useState( null );
	const [ pending, setPending ] = useState( null );
	const [ copying, setCopying ] = useState( false );
	const [ copyError, setCopyError ] = useState( '' );
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const albumName = decodeEntities( title ).trim() || __( 'Untitled Album', 'easy-lightbox-wp' );

	const copyHere = useCallback(
		( request = null ) => {
			const from = ref;
			setCopying( true );
			setCopyError( '' );
			copyAlbumForPage( { id: from, page } )
				.then( ( response ) => {
					const copy = Number( response?.id );
					if ( ! ( copy > 0 ) ) {
						throw new Error( '' );
					}
					setAsking( null );
					setPending( request ? { ref: copy, request } : null );
					setAttributes( { ref: copy } );
					createSuccessNotice(
						sprintf(
							/* translators: %s: the album's name. */
							__( 'This page now has its own copy of “%s”. Other pages keep the original.', 'easy-lightbox-wp' ),
							albumName
						),
						{
							type: 'snackbar',
							id: 'sp-shaped-album-copied',
							// Back to the original; the copy stays in Galleries & Albums.
							actions: [ { label: __( 'Undo', 'easy-lightbox-wp' ), onClick: () => setAttributes( { ref: from } ) } ],
						}
					);
				} )
				.catch( ( error ) => {
					const message = error?.message || __( 'The copy could not be made. The album is unchanged.', 'easy-lightbox-wp' );
					if ( request ) {
						setCopyError( message );
					} else {
						createErrorNotice( message, { type: 'snackbar', id: 'sp-shaped-album-copied' } );
					}
				} )
				.finally( () => setCopying( false ) );
		},
		[ ref, page, albumName, setAttributes, createSuccessNotice, createErrorNotice ]
	);

	// Once the copy shows here — editable, its covers loaded — make the change the
	// user asked for on it, as if they had used the tool on the copy itself.
	useEffect( () => {
		if ( ! pending || pending.ref !== ref || ! editable || ! saved || loading ) {
			return;
		}
		const { request } = pending;
		setPending( null );
		if ( 'add' === request.type ) {
			openAdd();
		} else if ( 'edit' === request.type ) {
			openEdit();
		} else if ( 'patch' === request.type ) {
			writeSaved( request.patch );
		}
	}, [ pending, ref, editable, saved, loading, openAdd, openEdit, writeSaved ] );

	const ask = ( request ) => {
		setCopyError( '' );
		setAsking( request );
	};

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
			// The ways to another album only where this page borrows the album; one it
			// owns is the original, edited right here (home.js).
			onOpen={ owned ? null : openOriginal }
			onCopy={ mayCopy ? () => copyHere() : null }
			copying={ copying }
			onPlace={ album && ! owned ? place : null }
		/>
	);

	const status = String( shown?.status || record.status || '' );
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
			{ editable && tiles.entry && <TileToolbar { ...tiles } /> }
			{ editable && ! tiles.entry && (
				<AlbumToolbar
					layout={ savedAttributes.layout }
					hasEntries={ entries.length > 0 }
					setAttributes={ writeSaved }
					openAdd={ openAdd }
					openEdit={ openEdit }
					layoutPopover={ layoutPopover }
				/>
			) }
			{ /* Elsewhere, the album's tools stay, each asking first where its change goes. */ }
			{ mayCopy && ! tiles.entry && (
				<AlbumToolbar
					layout={ savedAttributes.layout }
					hasEntries={ entries.length > 0 }
					setAttributes={ ( patch ) => ask( { type: 'patch', patch } ) }
					openAdd={ () => ask( { type: 'add' } ) }
					openEdit={ () => ask( { type: 'edit' } ) }
					layoutPopover={ layoutPopover }
				/>
			) }
			{ ! editable && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							className="sp-shaped-gallery-toolbar-action"
							icon={ pencil }
							text={ album ? __( 'Edit Original', 'easy-lightbox-wp' ) : __( 'Edit Gallery', 'easy-lightbox-wp' ) }
							onClick={ openOriginal }
						/>
					</ToolbarGroup>
				</BlockControls>
			) }

			{ /* On its home page an album gets every panel its own post has, writing to
			     the saved album. Elsewhere, and for a reusable gallery, the panels stay
			     in its own editor (Edit Original / Edit Gallery). */ }
			{ editable ? (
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

			{ editable && <SampleNotice samples={ samples } onReplace={ () => openReplace( samples ) } /> }

			{ album ? (
				<AlbumCanvas
					attributes={ savedAttributes }
					entries={ entries }
					rows={ rows }
					loading={ loading }
					error={ rowsError }
					onRetry={ refresh }
					onAdd={ editable ? openAdd : undefined }
					tiles={ editable ? tiles : undefined }
				/>
			) : (
				<GalleryPreview attributes={ savedAttributes } />
			) }

			{ modals }

			{ asking && (
				<CopyChoice
					name={ title }
					busy={ copying }
					error={ copyError }
					onEdit={ () => {
						setAsking( null );
						openOriginal();
					} }
					onCopy={ () => copyHere( asking ) }
					onClose={ () => setAsking( null ) }
				/>
			) }
		</div>
	);
}
