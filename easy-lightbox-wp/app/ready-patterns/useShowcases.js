/**
 * Ready Patterns — the Album Demos data layer.
 *
 * Album Demos are the demo pages the serving site publishes for the album feature:
 * a card and a live preview each. They are a separate list from the pattern
 * manifest, so they get their own small hook rather than a branch inside
 * `usePatternLibrary`. They are fetched when the library opens (`active`: the
 * Album tab exists), beside the manifest, so the Album tab shows its count before
 * anyone clicks it, as the Gallery tab does. That is a request to this site, which
 * answers from its own cache (`PatternLibrary::showcases()`), not to the provider.
 *
 * The list is hardened on the server (`PatternLibrary::showcases()`), exactly as
 * the manifest is; nothing here re-validates it.
 *
 * **Insert** brings the demo's album over whole: the server saves each of its
 * galleries as this site's own (exported by the serving site as a Ready Pattern
 * is, photos and all) and an album of them in the demo's design
 * (`PatternLibrary::insert_album()`), and the page gets the demo's section — its
 * heading, text and layout — with a placement of that album in it (`section.js`),
 * or the placement alone when the demo sent no section.
 * Administrators only — it creates posts — so the library offers it only when
 * `canImportAlbums` says so.
 *
 * **Use style** inserts an EMPTY album in a demo's design. The server hands over
 * the album's attributes with every post reference stripped
 * (`PatternLibrary::album_style()`), and the block lands as a new Album. On a page
 * that is the album setup — Add Galleries then saves a new album in this style
 * (`AlbumSetup` sends it); in a saved album's own editor it is the album itself.
 * Its layout is the demo's, so the setup opens on Add Galleries, not on the
 * layout picker a new Album opens on (`setupLayout.js`).
 */
import apiFetch from '@wordpress/api-fetch';
import { createBlock, parse } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { settleLayout } from '../blocks/gallery/album/setupLayout';
import { ENDPOINTS } from './constants';
import { placeBlocks } from './place';
import { insertedBlocks } from './section';

/** The block an album is (`shaped-gallery/gallery` with the galleries provider). */
const BLOCK = 'shaped-gallery/gallery';

/** The provider that makes the block an album (`kinds.js#ALBUM_PROVIDER`). */
const ALBUM_PROVIDER = 'galleries';

/**
 * @typedef {Object} ShowcasesState
 * @property {Array<Object>} showcases    Album Demo rows, in the serving site's order.
 * @property {Array<Object>} categories   Category Type facets the rows use.
 * @property {Array<Object>} layouts      Album Layout facets the rows use (none from an older provider).
 * @property {boolean}       isLoading    First load pending or in flight.
 * @property {boolean}       isRefreshing Manual refresh in flight.
 * @property {number}        insertingId  Demo whose style is loading, 0 when idle.
 * @property {string}        error        Human-readable error, '' when fine.
 */

/**
 * Load the Album Demos once, as soon as `active` is true.
 *
 * @param {boolean} active Whether the library has an Album tab (the Albums module is on).
 * @return {ShowcasesState & Object} State plus `refresh`, `insert` (style only),
 *                                    `insertAlbum` and `dismissError`.
 */
export default function useShowcases( active ) {
	const [ state, setState ] = useState( {
		showcases: [],
		categories: [],
		layouts: [],
		// True from the start, so the first look at the tab is the skeleton
		// rather than a flash of "No album demos" before the request goes out.
		isLoading: true,
		isRefreshing: false,
		insertingId: 0,
		error: '',
	} );

	const mounted = useRef( true );
	const requested = useRef( false );
	useEffect( () => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, [] );

	const patch = useCallback( ( next ) => {
		if ( mounted.current ) {
			setState( ( prev ) => ( { ...prev, ...next } ) );
		}
	}, [] );

	const load = useCallback(
		async ( refreshing = false ) => {
			patch( refreshing ? { isRefreshing: true } : { isLoading: true } );

			try {
				const list = await apiFetch(
					refreshing
						? { path: ENDPOINTS.SHOWCASES_REFRESH, method: 'POST' }
						: { path: ENDPOINTS.SHOWCASES }
				);
				patch( {
					showcases: Array.isArray( list?.showcases ) ? list.showcases : [],
					categories: Array.isArray( list?.categories ) ? list.categories : [],
					layouts: Array.isArray( list?.layouts ) ? list.layouts : [],
					error: '',
				} );
			} catch ( error ) {
				patch( {
					error:
						error?.message ||
						__( 'The album demos could not be loaded.', 'easy-lightbox-wp' ),
				} );
			} finally {
				patch( { isLoading: false, isRefreshing: false } );
			}
		},
		[ patch ]
	);

	useEffect( () => {
		if ( active && ! requested.current ) {
			requested.current = true;
			load( false );
		}
	}, [ active, load ] );

	const refresh = useCallback( () => load( true ), [ load ] );
	const dismissError = useCallback( () => patch( { error: '' } ), [ patch ] );

	/**
	 * Insert an empty album in a demo's style.
	 *
	 * The provider is never trusted to set what the block IS: `provider` is set
	 * here and `items` emptied whatever came back, on top of the server's own
	 * cleaning. A snackbar says what was inserted, because an album with no
	 * galleries is not what "insert" usually means.
	 *
	 * @param {number}   id        Showcase id.
	 * @param {Function} onSuccess Called once the block is in the canvas.
	 * @return {Promise<void>} Resolves when the attempt finishes.
	 */
	const insert = useCallback(
		async ( id, onSuccess ) => {
			patch( { insertingId: id, error: '' } );

			try {
				const response = await apiFetch( {
					path: ENDPOINTS.SHOWCASE_STYLE,
					method: 'POST',
					data: { id },
				} );

				const style = response?.attributes;
				if ( ! style || 'object' !== typeof style || Array.isArray( style ) ) {
					throw new Error( __( 'That album style could not be loaded.', 'easy-lightbox-wp' ) );
				}

				// The demo's design is the layout chosen: the setup skips its picker.
				const block = createBlock( BLOCK, { ...style, provider: ALBUM_PROVIDER, items: [] } );
				settleLayout( block.clientId );
				placeBlocks( [ block ] );

				patch( { insertingId: 0 } );
				if ( onSuccess ) {
					onSuccess();
				}

				dispatch( 'core/notices' ).createSuccessNotice(
					__( 'Album style added. Add your galleries to fill it.', 'easy-lightbox-wp' ),
					{ type: 'snackbar' }
				);
			} catch ( error ) {
				patch( {
					insertingId: 0,
					error:
						error?.message ||
						__( 'That album style could not be loaded.', 'easy-lightbox-wp' ),
				} );
			}
		},
		[ patch ]
	);

	/**
	 * Insert a demo's album, its galleries saved on this site.
	 *
	 * The server does all the writing in one request and undoes it on failure, so
	 * there is nothing to clean up here; the page only gets the placement once the
	 * album exists — inside the demo's section when the server sent one.
	 *
	 * @param {number}   id        Showcase id.
	 * @param {Function} onSuccess Called once the block is in the canvas.
	 * @return {Promise<void>} Resolves when the attempt finishes.
	 */
	const insertAlbum = useCallback(
		async ( id, onSuccess ) => {
			patch( { insertingId: id, error: '' } );

			try {
				// The post being edited becomes the album's home, the one page whose
				// placement edits it in place (`album/home.js`). A site template's id is
				// a string and names no post: the album then has no home.
				const page = Number( select( 'core/editor' )?.getCurrentPostId?.() );
				const response = await apiFetch( {
					path: ENDPOINTS.SHOWCASE_INSERT,
					method: 'POST',
					data: { id, ...( Number.isInteger( page ) && page > 0 ? { page } : {} ) },
				} );

				const album = Number( response?.album );
				if ( ! ( album > 0 ) ) {
					throw new Error( __( 'That album could not be inserted.', 'easy-lightbox-wp' ) );
				}

				placeBlocks( insertedBlocks( response?.content, album, { parse, createBlock } ) );

				patch( { insertingId: 0 } );
				if ( onSuccess ) {
					onSuccess();
				}

				const count = Number( response?.galleries ) || 0;
				dispatch( 'core/notices' ).createSuccessNotice(
					sprintf(
						/* translators: %d: number of galleries saved with the album. */
						_n(
							'Album added, with %d gallery saved to your Galleries.',
							'Album added, with %d galleries saved to your Galleries.',
							count,
							'easy-lightbox-wp'
						),
						count
					),
					{ type: 'snackbar' }
				);
			} catch ( error ) {
				patch( {
					insertingId: 0,
					error: error?.message || __( 'That album could not be inserted.', 'easy-lightbox-wp' ),
				} );
			}
		},
		[ patch ]
	);

	return { ...state, refresh, insert, insertAlbum, dismissError };
}
