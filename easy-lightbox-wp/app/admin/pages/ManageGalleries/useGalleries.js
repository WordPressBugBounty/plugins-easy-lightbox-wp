/**
 * Galleries & Albums data layer — one hook owning the list query and its mutations.
 *
 * Kept out of the components so the screen stays declarative and the request
 * bookkeeping (stale-response guarding, page clamping after a delete) lives in one
 * testable place. Every call goes to `shaped-gallery/v1/galleries` (or `/albums`,
 * Create Album's route), which is `can_manage()`-gated server-side; nothing here
 * decides permissions.
 *
 * `kind` filters the list to galleries or albums on the server (§26); `kinds` are
 * the per-kind totals the tabs show, unfiltered by search, and what the Trash holds.
 * `view` is the list or its Trash — ShapedGallery Pro's view, query args and refresh
 * rules, so a link or a habit carries over between the builds.
 */
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';

const BASE = 'shaped-gallery/v1/galleries';

/**
 * Most refused ids an Empty Trash run carries between rounds — the route's
 * `maxItems` (`GalleryController::TRASH_SKIP_MAX`). Past it the run ends and the
 * screen reports what stayed.
 */
const TRASH_SKIP_MAX = 1000;

/**
 * Galleries per page. Matches the REST default; the endpoint caps at 100.
 *
 * @type {number}
 */
export const PER_PAGE = 20;

/**
 * Query arg opening a status view (PHP `Dashboard::STATUS_ARG`); its one value is the
 * Trash (`Dashboard::STATUS_TRASH`). The list itself is named by no value.
 *
 * @type {string}
 */
export const STATUS_ARG = 'sg_status';

/**
 * Query arg naming the posts just moved to the Trash from their editor
 * (PHP `Dashboard::TRASHED_ARG`), comma-separated.
 *
 * @type {string}
 */
export const TRASHED_ARG = 'sg_trashed';

/**
 * The view a URL asks for.
 *
 * @param {string} search `location.search`.
 * @return {string} `trash` or `list`.
 */
export function viewFromSearch( search ) {
	return 'trash' === new URLSearchParams( search ).get( STATUS_ARG ) ? 'trash' : 'list';
}

/**
 * The same URL, naming `view` — the list by naming none.
 *
 * @param {string} href Absolute URL.
 * @param {string} view `trash` or `list`.
 * @return {string} URL.
 */
export function urlWithView( href, view ) {
	const url = new URL( href );
	if ( 'trash' === view ) {
		url.searchParams.set( STATUS_ARG, 'trash' );
	} else {
		url.searchParams.delete( STATUS_ARG );
	}
	return url.toString();
}

/**
 * The posts a URL says were just moved to the Trash: positive ids, once each, at
 * most 100 (the bulk route's own cap).
 *
 * @param {string} search `location.search`.
 * @return {Array<number>} Ids.
 */
export function trashedFromSearch( search ) {
	const raw = new URLSearchParams( search ).get( TRASHED_ARG ) || '';
	const ids = raw
		.split( ',' )
		.map( ( part ) => ( /^\d+$/.test( part.trim() ) ? Number( part.trim() ) : 0 ) )
		.filter( ( id ) => id > 0 );
	return [ ...new Set( ids ) ].slice( 0, 100 );
}

/**
 * The same URL without the just-trashed ids, so a reload does not say it again.
 *
 * @param {string} href Absolute URL.
 * @return {string} URL.
 */
export function urlWithoutTrashed( href ) {
	const url = new URL( href );
	url.searchParams.delete( TRASHED_ARG );
	return url.toString();
}

/**
 * List + mutate the stored galleries.
 *
 * @return {Object} List state and actions.
 */
export default function useGalleries() {
	const [ page, setPageState ] = useState( 1 );
	const [ search, setSearchState ] = useState( '' );
	const [ kind, setKindState ] = useState( '' );
	// The list (its tabs) or the Trash.
	const [ view, setViewState ] = useState( () =>
		'undefined' === typeof window ? 'list' : viewFromSearch( window.location.search )
	);
	const [ kinds, setKinds ] = useState( { gallery: 0, album: 0, trash: 0 } );
	const [ items, setItems ] = useState( [] );
	const [ total, setTotal ] = useState( 0 );
	const [ totalAll, setTotalAll ] = useState( 0 );
	const [ totalPages, setTotalPages ] = useState( 0 );
	const [ loading, setLoading ] = useState( true );
	const [ error, setError ] = useState( false );
	const [ busy, setBusy ] = useState( false );

	// Monotonic ticket: a slow response for an old query must not overwrite a newer
	// one (type-ahead search makes that ordinary, not theoretical).
	const ticketRef = useRef( 0 );

	const load = useCallback( () => {
		const ticket = ticketRef.current + 1;
		ticketRef.current = ticket;

		setLoading( true );
		setError( false );

		return apiFetch( {
			path: addQueryArgs( BASE, {
				page,
				per_page: PER_PAGE,
				search,
				// The Trash holds both kinds in one list.
				kind: 'trash' === view ? '' : kind,
				status: 'trash' === view ? 'trash' : '',
			} ),
		} )
			.then( ( response ) => {
				if ( ticket !== ticketRef.current ) {
					return;
				}
				setItems( Array.isArray( response?.items ) ? response.items : [] );
				setTotal( Number( response?.total || 0 ) );
				setTotalPages( Number( response?.totalPages || 0 ) );
				setKinds( {
					gallery: Number( response?.kinds?.gallery || 0 ),
					album: Number( response?.kinds?.album || 0 ),
					trash: Number( response?.kinds?.trash || 0 ),
				} );
				/*
				 * `totalAll` ignores the search term, which is the whole point: the
				 * screen chooses between its empty-state banner and the table on
				 * "does this site have galleries", not "did this query match any".
				 * Falling back to `total` keeps the hook working against an older
				 * server that does not send the field — with no search in play the
				 * two are equal anyway.
				 */
				setTotalAll(
					Number(
						undefined === response?.totalAll ? response?.total || 0 : response.totalAll
					)
				);
			} )
			.catch( () => {
				if ( ticket === ticketRef.current ) {
					setError( true );
					setItems( [] );
				}
			} )
			.finally( () => {
				if ( ticket === ticketRef.current ) {
					setLoading( false );
				}
			} );
	}, [ page, search, kind, view ] );

	/*
	 * The current query's load, for work that finishes after the render it started
	 * in. A mutation, Empty Trash, and an Undo kept in a notice all refresh the list
	 * once they are done; by then the user may have switched tab, page, search or
	 * view, and the `load` their render captured still asks for the old query — whose
	 * answer, being the newest ticket, would overwrite the table under the new view.
	 * Assigned before the effect below, so a refresh never reads a load older than
	 * the one on screen.
	 */
	const loadRef = useRef( load );
	useEffect( () => {
		loadRef.current = load;
	}, [ load ] );

	/**
	 * Refresh the list as it is on screen now, whenever this is called.
	 *
	 * @return {Promise} The load.
	 */
	const reload = useCallback( () => loadRef.current(), [] );

	useEffect( () => {
		load();
	}, [ load ] );

	// Deleting the last row of the last page leaves the request pointing past the end.
	useEffect( () => {
		if ( ! loading && totalPages > 0 && page > totalPages ) {
			setPageState( totalPages );
		}
	}, [ loading, page, totalPages ] );

	// A new search always starts at page one — page 3 of the previous query is
	// meaningless for a different result set.
	const setSearch = useCallback( ( value ) => {
		setSearchState( value );
		setPageState( 1 );
	}, [] );

	const setPage = useCallback( ( value ) => setPageState( Math.max( 1, Number( value ) || 1 ) ), [] );

	// A new tab is a new list, from its first page.
	const setKind = useCallback( ( value ) => {
		setKindState( 'gallery' === value || 'album' === value ? value : '' );
		setPageState( 1 );
	}, [] );

	// The Trash and the list are different lists: each starts at page one, unsearched.
	// Replaced, not pushed: Back leaves the screen rather than stepping between them.
	const setView = useCallback( ( value ) => {
		const next = 'trash' === value ? 'trash' : 'list';
		setViewState( next );
		setSearchState( '' );
		setPageState( 1 );
		window.history.replaceState( window.history.state, '', urlWithView( window.location.href, next ) );
	}, [] );

	/**
	 * Run a mutation, then refresh the list.
	 *
	 * @param {Object} request apiFetch options.
	 * @return {Promise<Object>} The mutation's response.
	 */
	const mutate = useCallback(
		( request ) => {
			setBusy( true );

			return apiFetch( request )
				.then( ( response ) => reload().then( () => response ) )
				.finally( () => setBusy( false ) );
		},
		[ reload ]
	);

	const duplicate = useCallback(
		( id ) => mutate( { path: `${ BASE }/${ Number( id ) }/duplicate`, method: 'POST' } ),
		[ mutate ]
	);

	/**
	 * Create an album of saved galleries, in the order given (`POST /albums`).
	 *
	 * @param {Object}        args
	 * @param {string}        args.title     Album name ('' for the server's default).
	 * @param {Array<number>} args.galleries Gallery ids.
	 * @return {Promise<Object>} `{ id, shortcode, item }`.
	 */
	const createAlbum = useCallback(
		( { title, galleries } ) =>
			mutate( {
				path: 'shaped-gallery/v1/albums',
				method: 'POST',
				data: { title, galleries: galleries.map( Number ) },
			} ),
		[ mutate ]
	);

	/**
	 * One action on a set of rows (`POST /galleries/bulk`): `trash`, `restore`,
	 * `delete` (for good) or `duplicate`. A single row goes the same way, so one
	 * route answers every Delete, Restore and Undo.
	 *
	 * @param {string}        action Action.
	 * @param {Array<number>} ids    Post ids.
	 * @return {Promise<Object>} `{ action, done, failed, deleted }`.
	 */
	const bulk = useCallback(
		( action, ids ) =>
			mutate( {
				path: `${ BASE }/bulk`,
				method: 'POST',
				data: { action, ids: ids.map( Number ) },
			} ),
		[ mutate ]
	);

	/**
	 * Empty the Trash: the server deletes in batches, so ask again while it says more
	 * remain. Each round names the posts earlier rounds could not delete (`skip`), so
	 * the server tries the next ones instead of the same refusals; a round that
	 * neither deleted nor refused anything ends the run, so it can never loop. The
	 * list is refreshed once, at the end.
	 *
	 * @return {Promise<{deleted: number, failed: number}>} How many went, and how many stayed.
	 */
	const emptyTrash = useCallback( async () => {
		setBusy( true );
		let deleted = 0;
		const failed = [];
		try {
			for ( ;; ) {
				const response = await apiFetch( {
					path: `${ BASE }/trash`,
					method: 'DELETE',
					data: { skip: [ ...failed ] },
				} );
				const gone = Array.isArray( response?.deleted ) ? response.deleted : [];
				const refused = Array.isArray( response?.failed ) ? response.failed : [];
				deleted += gone.length;
				failed.push( ...refused );
				if ( ! response?.remaining || ! ( gone.length || refused.length ) || failed.length >= TRASH_SKIP_MAX ) {
					break;
				}
			}
		} finally {
			await reload();
			setBusy( false );
		}
		return { deleted, failed: failed.length };
	}, [ reload ] );

	/**
	 * The rows for some posts, whatever their status — how the screen names posts
	 * trashed from their own editor. A read, so it never touches the busy state.
	 *
	 * @param {Array<number>} ids Post ids.
	 * @return {Promise<Array<Object>>} Rows.
	 */
	const rowsOf = useCallback(
		( ids ) =>
			ids.length
				? apiFetch( { path: addQueryArgs( BASE, { include: ids.map( Number ) } ) } ).then( ( response ) =>
					Array.isArray( response?.items ) ? response.items : []
				)
				: Promise.resolve( [] ),
		[]
	);

	return {
		items,
		total,
		totalAll,
		/**
		 * Whether the site has any saved gallery or album at all, search and tab
		 * notwithstanding: an empty Albums tab is the table's own empty row, not the
		 * first-run banner — the Trash included, so it stays reachable.
		 */
		hasAny: totalAll > 0 || kinds.gallery + kinds.album + kinds.trash > 0,
		totalPages,
		page,
		search,
		kind,
		kinds,
		loading,
		error,
		busy,
		setPage,
		setSearch,
		setKind,
		view,
		setView,
		reload,
		duplicate,
		bulk,
		emptyTrash,
		rowsOf,
		createAlbum,
	};
}
