/**
 * Add Galleries — pick galleries for an album, or make new ones on the spot.
 *
 * A screen of the plugin's media window (AlbumWindow). The cards are the site's
 * reusable (saved) galleries, newest first, with All · Saved · On Pages pills and
 * search; New Gallery is the first
 * card and opens its own screen in the same window. Clicking a card shows it in
 * Gallery Details and ticks it; the album's own galleries are shown but cannot be
 * ticked twice.
 *
 * ShapedGallery Pro's window, less its "On Pages" source (§26): Pro also lists the
 * galleries built with the block inside pages and makes one reusable when it is
 * added, through server code (`PageGalleries`, `PageGalleryPromoter`) this build
 * does not have. Its pill is drawn locked ({@see SourceFilter}); here a gallery on a
 * page is made reusable in its own editor first.
 *
 * Picks are local and kept in the order they were made, which is the order they join
 * the album. A gallery made with New Gallery is only saved when "Add to Album" is
 * pressed — before then the window has saved nothing, so closing it (after a
 * "Discard …?" check) leaves no trace. On Add, new galleries are saved one by one,
 * then the whole selection goes to `onAdd` at once; a gallery that fails to save
 * leaves the album untouched and the window open on Retry.
 *
 * A failure never claims "Nothing was changed" once something was saved: what is
 * already saved — and which pages were updated to show it — is said with the error
 * ({@see savedNote}), since closing the window does not undo it.
 */
import { createBlock, serialize } from '@wordpress/blocks';
import { Spinner } from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, plus } from '@wordpress/icons';
import { savedNote } from '@shaped-gallery/lib/saved-note';
import { AlbumWindow, ConfirmOverlay } from './AlbumWindow';
import { AlbumDetails, GalleryDetails, layoutOf } from './DetailsPanel';
import GalleryCard from './GalleryCard';
import { LargePreview, NewGalleryMain, NewGallerySettings } from './NewGalleryView';
import SourceFilter from './SourceFilter';
import { createGallery, listSaved } from './api';
import {
	discardCopy,
	draftEmpty,
	draftMissing,
	patchPick,
	pickSummary,
	pickedIds,
	putNew,
	removePick,
	savedKey,
	savedSoFar,
	togglePick,
	unsaved,
} from './picks';

const BLOCK = 'shaped-gallery/gallery';

/**
 * Placeholder cards while the first page loads: one row's worth, which CSS clips to
 * the columns the window actually has (`.sp-shaped-album-cards.is-loading`), so the
 * row is full at any width and no card spills onto a second. One row, not a page:
 * the total is unknown until the answer, and a site with three galleries must not
 * open on fifteen cards.
 */
const SKELETON_CARDS = 6;

/**
 * A fresh New Gallery, in the layout a new gallery block starts with.
 *
 * @return {Object} Draft.
 */
const freshDraft = () => ( { name: '', layout: createBlock( BLOCK ).attributes.layout, items: [], editKey: null } );

/**
 * A gallery's status, in the panel's words.
 *
 * @param {Object} row REST row.
 * @return {string} Status.
 */
const statusOf = ( row ) => ( 'publish' === row.status ? __( 'Published', 'easy-lightbox-wp' ) : row.statusLabel );

/**
 * A new gallery's cover: its first photo, at full size. The picked item's `url` is
 * `medium`, at most 300px on its long side, so a portrait's turns blurry across the
 * landscape cover boxes. A video gives its poster, never its file.
 *
 * @param {?Object} item The gallery's first MediaItem.
 * @return {string} URL ('' for none).
 */
const coverOf = ( item ) =>
	String( ( 'video' === item?.type ? item?.poster || item?.thumb : item?.full || item?.url ) || '' );

/**
 * @param {Object}        props
 * @param {Array<number>} props.inAlbum        Ids already in the album.
 * @param {Function}      props.onAdd          `( ids ) => Promise` — adds the picked galleries.
 * @param {Function}      props.onClose        Close without changing anything.
 * @param {Function}      [props.onEditAlbum]  Switch to Edit Album.
 * @param {boolean}       [props.carried]      Whether it holds unsaved changes made in Edit Album, which closing loses.
 * @param {string}        [props.albumTitle]   Album name.
 * @param {?Object}       [props.nameField]    A new album's name, editable in Album Details:
 *                                             `{ value, placeholder, onChange }`. Omitted:
 *                                             the name is shown, not edited (an album
 *                                             that exists is renamed in Album Settings).
 * @param {string}        [props.albumLayout]  Album layout id, for Album Details.
 * @param {number}        [props.albumColumns] Album columns, for Album Details.
 * @param {Array<string>} [props.albumCovers]  Album cover URLs, for Album Details.
 * @param {number}        [props.replacing]    How many sample galleries the picks replace
 *                                             (`replaceSamples()`); 0 adds as usual. Picking
 *                                             works the same, but the saved list leaves out
 *                                             every sample gallery: one picked would go
 *                                             straight back into the album it is replacing,
 *                                             without the album's title for it, and the
 *                                             sample notice would stay.
 * @return {JSX.Element} Window.
 */
export default function AddGalleriesModal( {
	inAlbum = [],
	onAdd,
	onClose,
	onEditAlbum,
	carried = false,
	albumTitle = '',
	nameField = null,
	albumLayout = 'grid',
	albumColumns = 3,
	albumCovers = [],
	replacing = 0,
} ) {
	const [ view, setView ] = useState( 'list' );
	const [ searchInput, setSearchInput ] = useState( '' );
	const [ search, setSearch ] = useState( '' );
	const [ rows, setRows ] = useState( [] );
	// Every row seen, by id: a picked gallery stays known after a search hides it.
	const [ known, setKnown ] = useState( {} );
	const [ page, setPage ] = useState( 1 );
	const [ totalPages, setTotalPages ] = useState( 0 );
	// Every reusable gallery, whatever the search: the Saved pill's count.
	const [ savedTotal, setSavedTotal ] = useState( 0 );
	// All · Saved. One source here, so both list the same galleries ({@see SourceFilter}).
	const [ filter, setFilter ] = useState( 'all' );
	// Whether the first, unsearched load found no reusable gallery (null until it ran).
	const [ savedEmpty, setSavedEmpty ] = useState( null );
	const [ loading, setLoading ] = useState( true );
	const [ loadError, setLoadError ] = useState( false );
	const [ reload, setReload ] = useState( 0 );

	const [ picks, setPicks ] = useState( [] );
	const [ active, setActive ] = useState( null );
	const [ flash, setFlash ] = useState( null );
	const [ busy, setBusy ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ confirm, setConfirm ] = useState( null );

	const [ draft, setDraft ] = useState( freshDraft );
	const [ tried, setTried ] = useState( false );
	const [ tab, setTab ] = useState( 'library' );
	const [ anchorId, setAnchorId ] = useState( null );
	const [ preview, setPreview ] = useState( false );

	const seq = useRef( 0 );
	const ticket = useRef( 0 );
	const checkedEmpty = useRef( false );
	const nameRef = useRef( null );
	const newCardRef = useRef( null );
	const shownView = useRef( view );
	const committing = useRef( false );

	const inAlbumSet = useMemo( () => new Set( inAlbum.map( Number ) ), [ inAlbum ] );
	// Replace lists the user's own galleries only — asked of the server, so the
	// Saved count and "Load more" agree with the cards.
	const samples = replacing > 0 ? 'exclude' : '';

	// A saved gallery's cover as this album shows it: its first photo (custom album
	// covers are Pro's, §26). `large`, as the cover boxes need.
	const savedCover = ( row ) => String( row?.cover?.large || row?.cover?.url || '' );
	const name = albumTitle || __( 'Untitled Album', 'easy-lightbox-wp' );
	const missing = draftMissing( draft );
	const dirty = picks.length > 0 || ( 'new' === view && ! draft.editKey && ! draftEmpty( draft ) );

	// Debounced search: type-ahead must not fire a request per keystroke. A new search
	// starts again from the first page (both set together, so one request runs).
	useEffect( () => {
		const timer = setTimeout( () => {
			setSearch( searchInput.trim() );
			setPage( 1 );
		}, 250 );
		return () => clearTimeout( timer );
	}, [ searchInput ] );

	useEffect( () => {
		const current = ++ticket.current;
		setLoading( true );
		setLoadError( false );
		listSaved( { kind: 'gallery', search, page, samples } )
			.then( ( response ) => {
				if ( current !== ticket.current ) {
					return;
				}
				const items = Array.isArray( response?.items ) ? response.items : [];
				setRows( ( previous ) => ( 1 === page ? items : [ ...previous, ...items ] ) );
				setKnown( ( previous ) => items.reduce( ( map, row ) => ( { ...map, [ Number( row.id ) ]: row } ), previous ) );
				setTotalPages( Number( response?.totalPages || 0 ) );
				setSavedTotal( Number( response?.totalAll ?? response?.total ?? 0 ) );
				if ( ! search ) {
					setSavedEmpty( ( previous ) => ( null === previous ? ! items.length : previous ) );
				}
			} )
			.catch( () => current === ticket.current && setLoadError( true ) )
			.finally( () => current === ticket.current && setLoading( false ) );
	}, [ search, page, reload, samples ] );

	// No saved galleries at all: open straight on making one. Asked once, when the
	// first load is in.
	useEffect( () => {
		if ( checkedEmpty.current || null === savedEmpty ) {
			return;
		}
		checkedEmpty.current = true;
		if ( savedEmpty ) {
			setView( 'new' );
		}
	}, [ savedEmpty ] );

	// Switching screens removes what had focus. New Gallery starts on its name; back on
	// the list, focus returns to the New Gallery card it was opened from.
	useEffect( () => {
		if ( shownView.current === view ) {
			return;
		}
		shownView.current = view;
		if ( 'new' === view ) {
			nameRef.current?.focus();
		} else {
			newCardRef.current?.focus();
		}
	}, [ view ] );

	useEffect( () => {
		if ( ! flash ) {
			return undefined;
		}
		const timer = setTimeout( () => setFlash( null ), 1800 );
		return () => clearTimeout( timer );
	}, [ flash ] );

	const resetDraft = () => {
		setDraft( freshDraft() );
		setTried( false );
		setTab( 'library' );
		setAnchorId( null );
		setPreview( false );
	};

	const backToList = () => {
		resetDraft();
		setView( 'list' );
	};

	const requestClose = () => {
		if ( busy ) {
			return;
		}
		if ( preview ) {
			setPreview( false );
			return;
		}
		if ( confirm ) {
			setConfirm( null );
			return;
		}
		// Edit Album's changes count only here: switching back to Edit Album keeps them.
		if ( dirty || carried ) {
			setConfirm( 'close' );
			return;
		}
		onClose();
	};

	const discard = () => {
		const reason = confirm;
		setConfirm( null );
		if ( 'draft' === reason ) {
			backToList();
		} else if ( 'clear' === reason ) {
			setPicks( [] );
			setActive( null );
			setError( '' );
		} else if ( 'edit' === reason ) {
			onEditAlbum();
		} else {
			onClose();
		}
	};

	const pickSaved = ( row ) => {
		const id = Number( row.id );
		setActive( savedKey( id ) );
		setError( '' );
		if ( ! inAlbumSet.has( id ) ) {
			setPicks( ( list ) => togglePick( list, id ) );
		}
	};

	const clearPicks = () => {
		if ( picks.some( ( pick ) => 'new' === pick.type ) ) {
			setConfirm( 'clear' );
			return;
		}
		setPicks( [] );
		setActive( null );
		setError( '' );
	};

	// Validate New Gallery and put it in the selection (or update the one it edits).
	const submitDraft = () => {
		if ( missing.name || missing.photos ) {
			setTried( true );
			if ( missing.name ) {
				nameRef.current?.focus();
			} else {
				setTab( 'library' );
			}
			return;
		}
		seq.current += 1;
		const key = draft.editKey || `n${ seq.current }`;
		setPicks( ( list ) => putNew( list, draft, key ) );
		setActive( key );
		setFlash( key );
		backToList();
	};

	const cancelDraft = () => {
		if ( ! draft.editKey && ! draftEmpty( draft ) ) {
			setConfirm( 'draft' );
			return;
		}
		backToList();
	};

	const editNew = ( pick ) => {
		setDraft( { name: pick.name, layout: pick.layout, items: pick.items, editKey: pick.key } );
		setTried( false );
		setTab( 'library' );
		setView( 'new' );
	};

	// Save one new gallery: `{ id, item }`, or a thrown error.
	const savePick = async ( pick ) => {
		const response = await createGallery( {
			title: pick.name,
			content: serialize( createBlock( BLOCK, { layout: pick.layout, items: pick.items } ) ),
		} );
		const id = Number( response?.id );
		if ( ! id ) {
			throw new Error();
		}
		return { id, item: response?.item };
	};

	// Save the new galleries one by one, then add the whole selection at once.
	const run = async () => {
		setError( '' );
		let list = picks;
		const todo = unsaved( list );

		for ( let index = 0; index < todo.length; index++ ) {
			const pick = todo[ index ];
			setBusy( { done: index, total: todo.length, current: pick.key } );
			try {
				const { id, item } = await savePick( pick );
				list = patchPick( list, pick.key, { id, failed: false, error: '' } );
				if ( item ) {
					setKnown( ( map ) => ( { ...map, [ id ]: item } ) );
				}
			} catch ( e ) {
				list = patchPick( list, pick.key, { failed: true, error: e?.message || '' } );
			}
			setPicks( list );
		}

		const failed = list.filter( ( pick ) => pick.failed ).length;
		const done = savedSoFar( list );
		if ( failed ) {
			setBusy( null );
			setError(
				[
					sprintf(
						/* translators: %d: number of galleries that failed to save. */
						_n(
							'%d gallery couldn’t be saved. Retry, or remove it. Nothing was added to the album yet.',
							'%d galleries couldn’t be saved. Retry, or remove them. Nothing was added to the album yet.',
							failed,
							'easy-lightbox-wp'
						),
						failed
					),
					savedNote( done.saved, 'none' ),
				]
					.filter( Boolean )
					.join( ' ' )
			);
			return;
		}

		setBusy( { done: todo.length, total: todo.length, current: null } );
		try {
			// On success the caller closes the window.
			await onAdd( pickedIds( list ) );
		} catch ( e ) {
			setBusy( null );
			// "Nothing was changed" only when it is true: no gallery saved by this window.
			const fallback = done.saved
				? __( 'The galleries could not be added to the album.', 'easy-lightbox-wp' )
				: __( 'The galleries could not be added. Nothing was changed.', 'easy-lightbox-wp' );
			setError( [ e?.message || fallback, savedNote( done.saved, 'retry' ) ].filter( Boolean ).join( ' ' ) );
		}
	};

	// The ref, not `busy`, refuses a second run: two clicks in one frame both see the
	// `busy` of the render before, and each would save the same galleries again.
	const commit = async () => {
		if ( committing.current || busy || ! picks.length ) {
			return;
		}
		committing.current = true;
		try {
			await run();
		} finally {
			committing.current = false;
		}
	};

	/* ---- Details panel ---- */

	const activePick = picks.find( ( pick ) => pick.key === active );
	const activeRow = active?.startsWith( 'g' ) ? known[ Number( active.slice( 1 ) ) ] : null;
	let details;
	if ( 'new' === view ) {
		details = (
			<NewGallerySettings
				draft={ draft }
				onChange={ ( patch ) => setDraft( ( current ) => ( { ...current, ...patch } ) ) }
				nameErr={ tried && missing.name }
				nameRef={ nameRef }
				onPreview={ () => setPreview( true ) }
			/>
		);
	} else if ( activePick && 'new' === activePick.type ) {
		details = (
			<GalleryDetails
				title={ activePick.name }
				isNew
				cover={ coverOf( activePick.items[ 0 ] ) }
				count={ activePick.items.length }
				layout={ activePick.layout }
				status={
					activePick.id
						? __( 'Reusable gallery', 'easy-lightbox-wp' )
						: __( 'New, saved when you add it', 'easy-lightbox-wp' )
				}
				note={ activePick.failed ? activePick.error || __( 'Couldn’t save. Retry from the bar below, or remove it.', 'easy-lightbox-wp' ) : '' }
				noteErr={ activePick.failed }
				actions={
					<>
						{ /* Saved already (an earlier Add that then failed on another): it is
						   a reusable gallery now, edited in its own editor, not re-made here. */ }
						{ ! activePick.id && (
							<button type="button" className="sp-shaped-album-btn is-ghost" onClick={ () => editNew( activePick ) }>
								{ __( 'Edit Gallery', 'easy-lightbox-wp' ) }
							</button>
						) }
						<button
							type="button"
							className="sp-shaped-album-btn"
							onClick={ () => {
								setPicks( ( list ) => removePick( list, activePick.key ) );
								setActive( null );
								setError( '' );
							} }
						>
							{ __( 'Remove', 'easy-lightbox-wp' ) }
						</button>
					</>
				}
			/>
		);
	} else if ( activeRow ) {
		const row = activeRow;
		const id = Number( row.id );
		const has = inAlbumSet.has( id );
		const on = picks.some( ( pick ) => pick.key === active );
		let note = '';
		if ( has ) {
			note = __( 'Already in this album.', 'easy-lightbox-wp' );
		} else if ( 'publish' !== row.status ) {
			note = __( 'Visitors see it once it’s published.', 'easy-lightbox-wp' );
		}
		details = (
			<GalleryDetails
				title={ row.title || __( 'Untitled Gallery', 'easy-lightbox-wp' ) }
				cover={ savedCover( row ) }
				count={ Number( row.count ) || 0 }
				layout={ row.layout }
				status={ statusOf( row ) }
				note={ note }
				actions={
					! has && (
						<button type="button" className="sp-shaped-album-btn is-ghost" aria-pressed={ on } onClick={ () => pickSaved( row ) }>
							{ on ? __( 'Remove from Selection', 'easy-lightbox-wp' ) : __( 'Add to Selection', 'easy-lightbox-wp' ) }
						</button>
					)
				}
			/>
		);
	} else {
		details = (
			<AlbumDetails
				name={ name }
				nameField={ nameField }
				count={ inAlbum.length }
				layout={ albumLayout }
				columns={ albumColumns }
				covers={ albumCovers }
				hint={ ( () => {
					if ( replacing ) {
						return __( 'Tick galleries on the left, or make a new one. They take the sample galleries’ place, in the order you pick them.', 'easy-lightbox-wp' );
					}
					return inAlbum.length
						? __( 'Click a gallery to see its details. The ones you tick join the end of the album; reorder them in Edit Album.', 'easy-lightbox-wp' )
						: __( 'Tick galleries on the left, or make a new one. They join the album in the order you pick them.', 'easy-lightbox-wp' );
				} )() }
			/>
		);
	}

	/* ---- Main column ---- */

	const made = picks.filter( ( pick ) => 'new' === pick.type );
	// Loading the first page of a list; "Load more" keeps the cards it adds to.
	const listing = loading && 1 === page;

	// Replace never lists the samples, so "yet" alone would deny galleries the
	// user can see in Galleries & Albums: it says "of your own".
	let empty = replacing
		? __( 'No galleries of your own yet. Make one with New Gallery.', 'easy-lightbox-wp' )
		: __( 'No galleries yet. Make one with New Gallery.', 'easy-lightbox-wp' );
	if ( search ) {
		empty = __( 'No galleries match.', 'easy-lightbox-wp' );
	} else if ( 'saved' === filter ) {
		empty = replacing
			? __( 'No saved galleries of your own yet. Make one with New Gallery.', 'easy-lightbox-wp' )
			: __( 'No saved galleries yet. Make one with New Gallery.', 'easy-lightbox-wp' );
	}

	const savedCard = ( row ) => {
		const id = Number( row.id );
		const key = savedKey( id );
		const has = inAlbumSet.has( id );
		return (
			<GalleryCard
				key={ key }
				url={ savedCover( row ) }
				count={ Number( row.count ) || 0 }
				title={ row.title || __( 'Untitled Gallery', 'easy-lightbox-wp' ) }
				meta={ has ? __( 'Already in this album', 'easy-lightbox-wp' ) : row.layoutLabel }
				picked={ picks.some( ( pick ) => pick.key === key ) }
				inAlbum={ has }
				active={ active === key }
				badge={ 'draft' === row.status ? row.statusLabel : '' }
				onClick={ () => pickSaved( row ) }
			/>
		);
	};

	const main =
		'new' === view ? (
			<NewGalleryMain
				draft={ draft }
				onItems={ ( items ) => setDraft( ( current ) => ( { ...current, items } ) ) }
				tab={ tab }
				onTab={ setTab }
				anchorId={ anchorId }
				onAnchor={ setAnchorId }
				photosErr={ tried && missing.photos }
			/>
		) : (
			<>
				<div className="sp-shaped-album-modal__bar">
					{ /* Before the first answer the count is unknown, not 0: the pills
					   hold a bar in its place, like the cards below them. */ }
					<SourceFilter
						value={ filter }
						count={ savedTotal }
						pending={ listing && ! savedTotal }
						onChange={ setFilter }
					/>
					<label className="screen-reader-text" htmlFor="sp-shaped-album-search">
						{ __( 'Search galleries', 'easy-lightbox-wp' ) }
					</label>
					<input
						id="sp-shaped-album-search"
						type="search"
						className="sp-shaped-album-search"
						value={ searchInput }
						placeholder={ __( 'Search galleries', 'easy-lightbox-wp' ) }
						autoComplete="off"
						onChange={ ( event ) => setSearchInput( event.target.value ) }
					/>
				</div>

				{ loadError && (
					<p className="sp-shaped-album-details__note is-err">
						{ __( 'Saved galleries could not be loaded.', 'easy-lightbox-wp' ) }{ ' ' }
						<button type="button" className="sp-shaped-album-linkbtn" onClick={ () => setReload( ( n ) => n + 1 ) }>
							{ __( 'Retry', 'easy-lightbox-wp' ) }
						</button>
					</p>
				) }
				{ /* A fresh list (opening, or a new search) shows only placeholder cards:
				   the New Gallery card alone would read as "you have no galleries", and
				   the window may yet open straight on New Gallery when that is true.
				   They are gallery cards' own frames, so the grid holds the shape the
				   list arrives in instead of jumping from a spinner to a page of cards. */ }
				{ listing ? (
					<>
						<p className="screen-reader-text" role="status">
							{ __( 'Loading galleries…', 'easy-lightbox-wp' ) }
						</p>
						<div className="sp-shaped-album-cards is-loading" aria-hidden="true">
							{ Array.from( { length: SKELETON_CARDS }, ( _, index ) => (
								<span key={ index } className="sp-shaped-album-card is-skeleton">
									<span className="sp-shaped-album-stack" />
									<span className="sp-shaped-album-card__b">
										<span className="sp-shaped-album-skel is-title" />
										<span className="sp-shaped-album-skel is-meta" />
									</span>
								</span>
							) ) }
						</div>
					</>
				) : (
				<div className="sp-shaped-album-cards">
					<button
						ref={ newCardRef }
						type="button"
						className="sp-shaped-album-card is-new"
						onClick={ () => {
							resetDraft();
							setView( 'new' );
						} }
					>
						{ /* An empty gallery card's frame, unseen: it gives this card a
						   gallery card's size of its own, so it keeps that size on a tab
						   with no gallery beside it to stretch to. */ }
						<span className="sp-shaped-album-card__size" aria-hidden="true">
							<span className="sp-shaped-album-stack" />
							<span className="sp-shaped-album-card__b" />
						</span>
						<span className="sp-shaped-album-card__new">
							<span className="sp-shaped-album-card__plus">
								<Icon icon={ plus } size={ 22 } />
							</span>
							<span className="sp-shaped-album-card__t">{ __( 'New Gallery', 'easy-lightbox-wp' ) }</span>
							<span className="sp-shaped-album-card__m">{ __( 'From your photos or new uploads', 'easy-lightbox-wp' ) }</span>
						</span>
					</button>

					{ made.map( ( pick ) => (
						<GalleryCard
							key={ pick.key }
							url={ coverOf( pick.items[ 0 ] ) }
							count={ pick.items.length }
							title={ pick.name }
							meta={
								<>
									<em className="sp-shaped-album-tag is-new">{ __( 'New', 'easy-lightbox-wp' ) }</em>
									{ layoutOf( pick.layout )?.label }
								</>
							}
							picked
							active={ active === pick.key }
							flash={ flash === pick.key }
							toggle={ false }
							ariaLabel={ sprintf(
								/* translators: %s: gallery name. */
								__( '%s, new, show details', 'easy-lightbox-wp' ),
								pick.name
							) }
							onClick={ () => setActive( pick.key ) }
						/>
					) ) }

					{ rows.map( savedCard ) }
				</div>
				) }

				{ ! listing && ! rows.length && ! loadError && <p className="sp-shaped-album-empty">{ empty }</p> }
				{ loading && ! listing && <Spinner /> }
				{ ! loading && page < totalPages && (
					<button type="button" className="sp-shaped-album-btn sp-shaped-album-modal__more" onClick={ () => setPage( ( p ) => p + 1 ) }>
						{ __( 'Load more', 'easy-lightbox-wp' ) }
					</button>
				) }
			</>
		);

	/* ---- Footer ---- */

	let footer = null;
	if ( 'new' === view ) {
		// Upload Files shows its own progress instead.
		footer =
			'upload' === tab ? null : (
				<>
					<span className="sp-shaped-gallery-media-modal__count">
						{ sprintf(
							/* translators: %d: number of photos picked. */
							_n( '%d photo selected', '%d photos selected', draft.items.length, 'easy-lightbox-wp' ),
							draft.items.length
						) }
					</span>
					{ draft.items.length > 0 && (
						<button type="button" className="sp-shaped-album-linkbtn" onClick={ () => setDraft( ( current ) => ( { ...current, items: [] } ) ) }>
							{ __( 'Clear', 'easy-lightbox-wp' ) }
						</button>
					) }
					<span className="sp-shaped-album-modal__acts">
						<button type="button" className="sp-shaped-gallery-btn" onClick={ cancelDraft }>
							{ __( 'Cancel', 'easy-lightbox-wp' ) }
						</button>
						<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary" onClick={ submitDraft }>
							{ draft.editKey ? __( 'Save Changes', 'easy-lightbox-wp' ) : __( 'Create Gallery', 'easy-lightbox-wp' ) }
						</button>
					</span>
				</>
			);
	} else {
		const count = picks.length;
		let summary = pickSummary( count, replacing > 0 );
		if ( busy ) {
			summary = __( 'Saving. The album updates when everything is saved.', 'easy-lightbox-wp' );
		} else if ( error ) {
			summary = (
				<>
					{ error }{ ' ' }
					<button type="button" className="sp-shaped-album-linkbtn" onClick={ commit }>
						{ __( 'Retry', 'easy-lightbox-wp' ) }
					</button>
				</>
			);
		}
		footer = (
			<>
				{ count > 0 && (
					<div className="sp-shaped-album-sel">
						{ picks.map( ( pick ) => {
							const row = 'saved' === pick.type ? known[ pick.id ] : null;
							const label = row ? row.title : pick.name;
							let url = row?.cover?.url;
							if ( 'new' === pick.type ) {
								url = pick.items[ 0 ]?.thumb || pick.items[ 0 ]?.url;
							}
							const saving = busy?.current === pick.key;
							return (
								<button
									key={ pick.key }
									type="button"
									className={ [
										'sp-shaped-album-sel__th',
										active === pick.key ? 'is-active' : '',
										pick.failed ? 'is-failed' : '',
									].filter( Boolean ).join( ' ' ) }
									title={ label }
									aria-label={ pick.failed ? sprintf(
										/* translators: %s: gallery name. */
										__( '%s, couldn’t save', 'easy-lightbox-wp' ),
										label
									) : label }
									disabled={ !! busy }
									onClick={ () => setActive( pick.key ) }
								>
									{ url && <img src={ url } alt="" /> }
									{ saving && <Spinner /> }
								</button>
							);
						} ) }
					</div>
				) }
				<span className="sp-shaped-gallery-media-modal__count">
					{ count
						? sprintf(
							/* translators: %d: number of picked galleries. */
							__( '%d selected', 'easy-lightbox-wp' ),
							count
						)
						: __( 'Nothing selected', 'easy-lightbox-wp' ) }
				</span>
				{ count > 0 && ! busy && (
					<button type="button" className="sp-shaped-album-linkbtn" onClick={ clearPicks }>
						{ __( 'Clear', 'easy-lightbox-wp' ) }
					</button>
				) }
				<p className={ `sp-shaped-album-sel__sum${ error && ! busy ? ' is-err' : '' }` } role="status">
					{ summary }
				</p>
				<button
					type="button"
					className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary"
					disabled={ ! count || !! busy }
					onClick={ commit }
				>
					{ busy && <Spinner /> }
					{ busy && busy.total > 0 && busy.done < busy.total
						? sprintf(
							/* translators: 1: gallery being saved, 2: galleries to save. */
							__( 'Adding %1$d of %2$d…', 'easy-lightbox-wp' ),
							busy.done + 1,
							busy.total
						)
						: null }
					{ busy && ! ( busy.total > 0 && busy.done < busy.total ) && ! replacing ? __( 'Adding…', 'easy-lightbox-wp' ) : null }
					{ busy && ! ( busy.total > 0 && busy.done < busy.total ) && replacing ? __( 'Replacing…', 'easy-lightbox-wp' ) : null }
					{ ! busy && count && ! replacing
						? sprintf(
							/* translators: %d: number of picked galleries. */
							_n( 'Add %d to Album', 'Add %d to Album', count, 'easy-lightbox-wp' ),
							count
						)
						: null }
					{ ! busy && count && replacing
						? sprintf(
							/* translators: %d: number of picked galleries. */
							_n( 'Replace with %d Gallery', 'Replace with %d Galleries', count, 'easy-lightbox-wp' ),
							count
						)
						: null }
					{ ! busy && ! count && ! replacing ? __( 'Add to Album', 'easy-lightbox-wp' ) : null }
					{ ! busy && ! count && replacing ? __( 'Replace Samples', 'easy-lightbox-wp' ) : null }
				</button>
			</>
		);
	}

	/* ---- Window ---- */

	const actions = [
		...( onEditAlbum && inAlbum.length
			? [ { id: 'edit', label: __( 'Edit Album', 'easy-lightbox-wp' ), onClick: () => ( dirty ? setConfirm( 'edit' ) : onEditAlbum() ) } ]
			: [] ),
		{ id: 'add', label: __( 'Add Galleries', 'easy-lightbox-wp' ), current: true },
	];

	let title;
	if ( 'new' === view ) {
		title = draft.editKey ? (
			__( 'Edit Gallery', 'easy-lightbox-wp' )
		) : (
			<>
				{ __( 'New Gallery', 'easy-lightbox-wp' ) }
				<span className="sp-shaped-album-modal__for">
					{ sprintf(
						/* translators: %s: album name. */
						__( 'for %s', 'easy-lightbox-wp' ),
						name
					) }
				</span>
			</>
		);
	} else if ( replacing ) {
		title = (
			<>
				{ __( 'Replace Sample Galleries', 'easy-lightbox-wp' ) }
				<span className="sp-shaped-album-modal__for">
					{ sprintf(
						/* translators: %s: album name. */
						__( 'in %s', 'easy-lightbox-wp' ),
						name
					) }
				</span>
			</>
		);
	} else {
		title = (
			<>
				{ __( 'Add Galleries', 'easy-lightbox-wp' ) }
				<span className="sp-shaped-album-modal__for">
					{ sprintf(
						/* translators: %s: album name. */
						__( 'to %s', 'easy-lightbox-wp' ),
						name
					) }
				</span>
			</>
		);
	}

	let overlay = null;
	if ( confirm ) {
		const copy = discardCopy( confirm, picks, carried );
		overlay = <ConfirmOverlay { ...copy } onKeep={ () => setConfirm( null ) } onConfirm={ discard } />;
	} else if ( preview && 'new' === view ) {
		overlay = <LargePreview draft={ draft } onClose={ () => setPreview( false ) } />;
	}

	// The window's name follows its heading.
	let label = replacing
		? sprintf(
			/* translators: %s: album name. */
			__( 'Replace Sample Galleries in %s', 'easy-lightbox-wp' ),
			name
		)
		: sprintf(
			/* translators: %s: album name. */
			__( 'Add Galleries to %s', 'easy-lightbox-wp' ),
			name
		);
	if ( 'new' === view ) {
		label = draft.editKey
			? __( 'Edit Gallery', 'easy-lightbox-wp' )
			: sprintf(
				/* translators: %s: album name. */
				__( 'New Gallery for %s', 'easy-lightbox-wp' ),
				name
			);
	}

	return (
		<AlbumWindow
			label={ label }
			actions={ actions }
			title={ title }
			onClose={ requestClose }
			onBack={ 'new' === view ? cancelDraft : undefined }
			backLabel={ __( 'Back to Add Galleries', 'easy-lightbox-wp' ) }
			busy={ !! busy }
			footer={ footer }
			overlay={ overlay }
		>
			<section className={ `sp-shaped-gallery-media-modal__main sp-shaped-album-modal__main${ 'new' === view ? ' is-new' : '' }` } aria-busy={ loading }>
				{ main }
			</section>
			{ details }
		</AlbumWindow>
	);
}
