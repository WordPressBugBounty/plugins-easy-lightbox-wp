/**
 * What a gallery block is, and what follows from that.
 *
 * One block draws galleries, albums and placements of saved ones; the differences are
 * data here rather than branches spread through the editor. The PHP half of the same
 * facts lives on the galleries provider (`GalleriesProvider::layouts()` /
 * `locked_options()`), which the server enforces whatever the editor shows.
 */

/** The provider whose items are saved galleries — what makes a block an album. */
export const ALBUM_PROVIDER = 'galleries';

/**
 * The layouts an album is offered: Pro's six, in the order the pickers draw them —
 * the free ones first (Grid, Masonry), then the locks with Pro's album-only
 * Carousel leading (Carousel, Metro, Justified, Staggered). In this build the
 * capability map (`albumProLayouts`) offers Grid and Masonry, which draw a cover as
 * a tile like any photo, and locks the other four: they are shown as locks, and the
 * server draws an album stored in one as Grid (`GalleriesProvider::layouts()`,
 * `ProFeatures::clamp()`).
 */
export const ALBUM_LAYOUTS = [ 'grid', 'masonry', 'carousel', 'metro', 'justified', 'staggered' ];

/**
 * Whether an album layout is drawn in the album's Columns — Pro's rule. Metro keeps
 * its own tracks, Justified fills rows to a height and the Carousel sizes its slides
 * by Visible Neighbours, so none offers the control, and a column count named
 * beside them describes nothing on the page.
 *
 * @param {string} layout Layout id.
 * @return {boolean} Whether Columns applies.
 */
export const hasAlbumColumns = ( layout ) => ! [ 'metro', 'justified', 'carousel' ].includes( layout );

/**
 * Which editor a block gets.
 *
 * - `reference` — a placement of a saved gallery or album (`ref`); it holds nothing
 *   of its own and edits the saved post.
 * - `album` — an album being edited in its own saved post.
 * - `albumSetup` — an Album just inserted on a page: it becomes a saved album, and
 *   this block a reference to it, when its first galleries are added.
 * - `gallery` — everything else, i.e. every block that existed before albums.
 *
 * @param {Object}  attributes  Block attributes.
 * @param {boolean} inSavedPost Whether the editor is editing a saved gallery/album post.
 * @return {string} Kind.
 */
export function blockKind( attributes = {}, inSavedPost = false ) {
	if ( Number( attributes.ref ) > 0 ) {
		return 'reference';
	}
	if ( ALBUM_PROVIDER === attributes.provider ) {
		return inSavedPost ? 'album' : 'albumSetup';
	}
	return 'gallery';
}

/**
 * Whether the block's items are galleries.
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} True for an album.
 */
export function isAlbum( attributes = {} ) {
	return ALBUM_PROVIDER === attributes.provider;
}

/**
 * What a placement (`{ ref }`) shows: 'album', 'gallery', or null while that isn't
 * known — the saved post has not loaded, or holds no gallery block any more.
 *
 * A placement stores nothing but the id, so its attributes cannot answer this; the
 * saved post can. Read the way the placement's own editor reads it (`ReferenceEdit`):
 * the post's blocks when the editor has edited them, else its stored content, of
 * which only the first gallery block's opening comment is decoded — enough to name
 * the kind without parsing every block on every check.
 *
 * @param {?Object} edited The saved post's edited entity record.
 * @return {?string} 'album' | 'gallery' | null.
 */
export function placedKind( edited ) {
	if ( ! edited || 'object' !== typeof edited ) {
		return null;
	}

	if ( Array.isArray( edited.blocks ) ) {
		const block = edited.blocks.find( ( candidate ) => 'shaped-gallery/gallery' === candidate?.name );
		if ( block ) {
			return isAlbum( block.attributes || {} ) ? 'album' : 'gallery';
		}
	}

	const raw = edited.content && 'object' === typeof edited.content ? edited.content.raw : edited.content;
	if ( 'string' !== typeof raw ) {
		return null;
	}

	const opener = raw.match( /<!--\s+wp:shaped-gallery\/gallery(?:\s+(\{[\s\S]*?\}))?\s+\/?-->/ );
	if ( ! opener ) {
		return null;
	}

	let attributes = {};
	try {
		attributes = opener[ 1 ] ? JSON.parse( opener[ 1 ] ) : {};
	} catch ( e ) {
		attributes = {};
	}

	return isAlbum( attributes ) ? 'album' : 'gallery';
}

/**
 * Inspector panels per item source. An album's covers link to their galleries, so
 * nothing that competes with that click (lightbox, Ajax pagination, the category
 * filter, search) is offered — the server holds the same values whatever is stored.
 *
 * An album's sidebar is Layout, Album and Advanced Settings only. Image & Video and
 * Content style the PHOTOS of a gallery; an album's tiles are covers whose text
 * Album Settings already decides, and Motion Effects is held off by the server
 * (`GalleriesProvider::locked_options()`), so those panels would be controls for
 * nothing an album shows.
 */
const PANELS = {
	gallery: {
		pagination: true,
		clickAction: true,
		filterSearch: true,
		imageVideo: true,
		content: true,
		motion: true,
		album: false,
	},
	album: {
		pagination: false,
		clickAction: false,
		filterSearch: false,
		imageVideo: false,
		content: false,
		motion: false,
		album: true,
	},
};

/**
 * @param {Object} attributes Block attributes.
 * @return {Object<string,boolean>} Panel flags, keyed as in PANELS.
 */
export function panelsFor( attributes = {} ) {
	return isAlbum( attributes ) ? PANELS.album : PANELS.gallery;
}

/**
 * The layouts the block may switch to, or null for every layout.
 *
 * @param {Object} attributes Block attributes.
 * @return {?string[]} Layout ids.
 */
export function layoutsFor( attributes = {} ) {
	return isAlbum( attributes ) ? ALBUM_LAYOUTS : null;
}

/**
 * What a new album starts as — the PHP `AlbumDefaults::attributes()`, shipped in the
 * shared payload so an album made here and one made from the dashboard start
 * identical. The fallback only matters outside WordPress (tests).
 *
 * @return {Object} Attributes.
 */
export function albumDefaults() {
	const fromServer = 'undefined' !== typeof window ? window.shaped_gallery_data?.albumDefaults : null;

	return fromServer && 'object' === typeof fromServer
		? fromServer
		: { provider: ALBUM_PROVIDER, layout: 'grid', clickAction: 'url', album: { stacked: true } };
}

/**
 * Whether the Albums module is switched on (`Modules\Albums`, `albumsEnabled` in
 * the shared payload).
 *
 * `wp_localize_script()` stringifies top-level scalars, so "off" arrives as `""`
 * — truthiness reads both. A missing flag (the payload never printed, or a test
 * outside WordPress) defaults OPEN, as every module read in the editor does: the
 * render-side gate is what enforces "off", so a stale editor showing a dead album
 * is the only failure mode, never the reverse.
 *
 * @return {boolean} Whether album surfaces are drawn.
 */
export function albumsEnabled() {
	if ( 'undefined' === typeof window ) {
		return true;
	}

	return !! ( window.shaped_gallery_data?.albumsEnabled ?? true );
}

/**
 * The saved-gallery post type (`PostType::POST_TYPE`).
 *
 * @return {string} Post type.
 */
export function galleryPostType() {
	return ( 'undefined' !== typeof window && window.shaped_gallery_data?.postType ) || 'shaped_gallery';
}
