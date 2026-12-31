/**
 * The album editor's REST calls — on the plugin's own `shaped-gallery/v1` routes,
 * which carry the capability checks (and apiFetch the nonce), except creating a
 * gallery, which is core's (see `createGallery()`).
 */
import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { galleryPostType } from './kinds';

const BASE = 'shaped-gallery/v1';

/** The list route's own `per_page` ceiling. */
export const PAGE_SIZE = 100;

/**
 * Rows for exactly these galleries, in this order, whatever their status — how the
 * album editor learns what each of its galleries is now. A deleted gallery has no
 * row.
 *
 * @param {Array<number>} ids Gallery ids.
 * @return {Promise<Array<Object>>} Rows.
 */
export function fetchGalleriesById( ids ) {
	const list = ( ids || [] ).filter( ( id ) => Number( id ) > 0 );
	if ( ! list.length ) {
		return Promise.resolve( [] );
	}

	// The route caps `include` at one page; an album larger than that loads in pages.
	const chunks = [];
	for ( let i = 0; i < list.length; i += PAGE_SIZE ) {
		chunks.push( list.slice( i, i + PAGE_SIZE ) );
	}

	return Promise.all(
		chunks.map( ( chunk ) =>
			apiFetch( { path: addQueryArgs( `${ BASE }/galleries`, { include: chunk } ) } ).then( ( response ) =>
				Array.isArray( response?.items ) ? response.items : []
			)
		)
	).then( ( pages ) => pages.flat() );
}

/**
 * One page of saved posts, newest first.
 *
 * @param {Object} args
 * @param {string} args.kind      'gallery' | 'album'.
 * @param {string} [args.search]  Search text.
 * @param {number} [args.page]    Page, 1-based.
 * @param {string} [args.samples] 'exclude' leaves out an Album Demo's sample
 *                                galleries, from the rows and the totals alike.
 * @return {Promise<Object>} `{ items, total, totalPages, page }`.
 */
export function listSaved( { kind, search = '', page = 1, samples = '' } ) {
	return apiFetch( {
		path: addQueryArgs( `${ BASE }/galleries`, {
			kind,
			search,
			page,
			per_page: PAGE_SIZE,
			...( samples ? { samples } : {} ),
		} ),
	} );
}

/**
 * Create an album of saved galleries.
 *
 * @param {Object}        args
 * @param {string}        args.title      Album title.
 * @param {Array<number>} args.galleries  Gallery ids, in order.
 * @param {?Object}       [args.style]    The album's design (block attributes); the
 *                                        server keeps only what may style an album.
 *                                        Omitted: the album defaults.
 * @param {number}        [args.namedFor] The post the title was taken from: the
 *                                        album then keeps up with that post's title
 *                                        (`Core\AlbumNaming`). Omitted: none.
 * @param {boolean}       [args.ownName]  Whether the user typed the title: the album
 *                                        keeps it, and the post is only its home.
 * @return {Promise<Object>} `{ id, shortcode, item }`.
 */
export function createAlbum( { title, galleries, style = null, namedFor = 0, ownName = false } ) {
	const page = Number( namedFor );
	return apiFetch( {
		path: `${ BASE }/albums`,
		method: 'POST',
		data: {
			title,
			galleries,
			...( style ? { style } : {} ),
			...( Number.isInteger( page ) && page > 0 ? { named_for: page } : {} ),
			...( ownName ? { own_name: true } : {} ),
		},
	} );
}

/**
 * Create (and publish) a saved gallery, and read back its row.
 *
 * Through core's own REST route for the post type (`saveEntityRecord`), not a
 * plugin route: this build has no write route for gallery content (§4) — saving a
 * gallery goes where core's editor saves one, with core's capability checks and
 * content filters. ShapedGallery Pro posts to its own `/galleries` route instead;
 * the gallery made is the same post either way. The row the window shows is then
 * read through `/galleries?include=`, so it has the same shape as every other row.
 *
 * @param {Object} args
 * @param {string} args.title   Gallery title.
 * @param {string} args.content Serialized gallery block.
 * @return {Promise<Object>} `{ id, item }`.
 */
export async function createGallery( { title, content } ) {
	const post = await dispatch( coreStore ).saveEntityRecord(
		'postType',
		galleryPostType(),
		{ title, content, status: 'publish' },
		{ throwOnError: true }
	);
	const id = Number( post?.id );
	if ( ! id ) {
		throw new Error( __( 'The gallery could not be saved.', 'easy-lightbox-wp' ) );
	}

	// From here the gallery EXISTS. A read-back that fails is not a failed save: thrown,
	// it left the pick failed with no id, and Retry created the same gallery again.
	// Without its row the window still has the pick's own name, layout and photos.
	const [ item = null ] = await fetchGalleriesById( [ id ] ).catch( () => [] );

	return { id, item };
}

/**
 * Copy an album for the page being edited: the copy keeps the album's name, and
 * that page becomes its home, where its placement edits it (`home.js`).
 *
 * @param {Object} args
 * @param {number} args.id   The album to copy.
 * @param {number} args.page The post being edited.
 * @return {Promise<Object>} `{ id, item }`.
 */
export function copyAlbumForPage( { id, page } ) {
	return apiFetch( { path: `${ BASE }/galleries/${ Number( id ) }/duplicate`, method: 'POST', data: { page: Number( page ) } } );
}
