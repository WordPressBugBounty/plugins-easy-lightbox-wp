/**
 * An album's entries — pure operations on the `items` attribute of an album block.
 *
 * An entry is a REFERENCE: `{ id, title, description, coverImage }`, where `id` is a
 * saved gallery's post id and the rest are the album's own choices for it (empty =
 * use the gallery's). `coverImage` is an image of the album's own — a Media Library
 * attachment id, uploaded for the cover; without one the cover is the gallery's first
 * photo. Nothing about the gallery itself — its photos, its cover URL, its count —
 * is ever stored here; the editor loads that fresh (`useAlbumGalleries`)
 * and the renderer resolves it on every page view. Every write goes through
 * `cleanEntries()`, so a hydrated preview item can never be persisted by accident.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { placeholderSrc } from '@shaped-gallery/lib/video-poster';
import { lockedPlaceholderSrc } from '@shaped-gallery/lib/locked';

/**
 * An album's own cover image id: a positive attachment id, else 0. The twin of
 * `GalleryCover::image_id()`.
 *
 * @param {*} raw Stored value.
 * @return {number} Attachment id, or 0.
 */
export function coverImageId( raw ) {
	const numeric = 'number' === typeof raw || ( 'string' === typeof raw && /^\d+$/.test( raw ) );
	const id = numeric ? Number( raw ) : 0;
	return Number.isInteger( id ) && id > 0 ? id : 0;
}

/**
 * One entry, reduced to the four stored fields with their types fixed.
 *
 * @param {Object} raw Candidate entry (stored, or a hydrated preview item).
 * @return {?Object} Entry, or null when it names no gallery.
 */
export function cleanEntry( raw ) {
	const id = Number( raw?.id );
	if ( ! Number.isInteger( id ) || id <= 0 ) {
		return null;
	}

	return {
		id,
		title: 'string' === typeof raw.title ? raw.title : '',
		description: 'string' === typeof raw.description ? raw.description : '',
		coverImage: coverImageId( raw.coverImage ),
	};
}

/**
 * Valid, unique entries in their stored order.
 *
 * @param {Array} list Candidate entries.
 * @return {Array<Object>} Entries.
 */
export function cleanEntries( list ) {
	const seen = new Set();
	const out = [];
	( Array.isArray( list ) ? list : [] ).forEach( ( raw ) => {
		const entry = cleanEntry( raw );
		if ( entry && ! seen.has( entry.id ) ) {
			seen.add( entry.id );
			out.push( entry );
		}
	} );
	return out;
}

/**
 * Add galleries to the end of the album, in the order they were picked. A gallery
 * already in the album is not added twice.
 *
 * @param {Array}         entries Current entries.
 * @param {Array<number>} ids     Picked gallery ids, in pick order.
 * @return {Array<Object>} Entries.
 */
export function appendGalleries( entries, ids ) {
	return cleanEntries( [ ...cleanEntries( entries ), ...( ids || [] ).map( ( id ) => ( { id } ) ) ] );
}

/**
 * The album's galleries that are an Album Demo's sample content, in album order.
 *
 * Read from each gallery's REST row (`sample`, {@see AlbumImport::is_sample()}), so
 * a gallery whose row has not loaded is not counted: the notice that asks to
 * replace samples never names a gallery it cannot see.
 *
 * @param {Array}  entries Album entries.
 * @param {Object} rows    Gallery id => REST row.
 * @return {Array<number>} Gallery ids.
 */
export function sampleIds( entries, rows ) {
	return cleanEntries( entries )
		.filter( ( entry ) => true === rows?.[ entry.id ]?.sample )
		.map( ( entry ) => entry.id );
}

/**
 * The sample galleries `SampleNotice` offers to replace: an inserted Album Demo's.
 *
 * Only an album an Album Demo's Insert made is asked about (its own row's `sample`).
 * An album the user built with the Album block may pick up a sample gallery a demo
 * once brought in, and that is their choice, not something left to replace.
 *
 * @param {?Object} albumRow The album's own REST row (`useAlbumGalleries`).
 * @param {Array}   entries  Album entries.
 * @param {Object}  rows     Gallery id => REST row.
 * @return {Array<number>} Gallery ids; [] for an album the user built.
 */
export function demoSamples( albumRow, entries, rows ) {
	return true === albumRow?.sample ? sampleIds( entries, rows ) : [];
}

/**
 * Replace an album's sample galleries with picked ones.
 *
 * The picked galleries take the place of the first sample, in pick order, and the
 * other samples go. Every other entry keeps its place and the album's own choices
 * for it. A sample's choices (its title, description and cover in this album) go
 * with it: they described the demo's gallery, not the one replacing it. A picked
 * gallery that is already in the album, and is not a sample, stays where it was.
 *
 * @param {Array}         entries Album entries.
 * @param {Array<number>} samples Sample gallery ids to replace.
 * @param {Array<number>} ids     Picked gallery ids, in pick order.
 * @return {Array<Object>} Entries.
 */
export function replaceSamples( entries, samples, ids ) {
	const current = cleanEntries( entries );
	const drop = new Set( ( samples || [] ).map( Number ) );
	const kept = new Set( current.filter( ( entry ) => ! drop.has( entry.id ) ).map( ( entry ) => entry.id ) );
	const picked = ( ids || [] ).map( Number ).filter( ( id ) => ! kept.has( id ) ).map( ( id ) => ( { id } ) );

	const out = [];
	let placed = false;
	current.forEach( ( entry ) => {
		if ( ! drop.has( entry.id ) ) {
			out.push( entry );
		} else if ( ! placed ) {
			out.push( ...picked );
			placed = true;
		}
	} );
	if ( ! placed ) {
		out.push( ...picked );
	}

	return cleanEntries( out );
}

/**
 * Whether two entry lists would store the same album: the same galleries in the
 * same order, with the same title, description and cover for each.
 *
 * Compared after {@see cleanEntries}, so what an album holds but never stores (a
 * hydrated preview field, a duplicate, an id given as a string) is not a change —
 * opening Edit Album and closing it again must never be asked about.
 *
 * @param {Array} a Entries.
 * @param {Array} b Entries.
 * @return {boolean} Whether they are the same.
 */
export function sameEntries( a, b ) {
	const left = cleanEntries( a );
	const right = cleanEntries( b );

	return (
		left.length === right.length &&
		left.every(
			( entry, index ) =>
				entry.id === right[ index ].id &&
				entry.title === right[ index ].title &&
				entry.description === right[ index ].description &&
				entry.coverImage === right[ index ].coverImage
		)
	);
}

/**
 * Move the entry at `from` to `to` (clamped to the list).
 *
 * @param {Array}  entries Entries.
 * @param {number} from    Current index.
 * @param {number} to      Target index.
 * @return {Array<Object>} Entries.
 */
export function moveEntry( entries, from, to ) {
	const list = cleanEntries( entries );
	if ( from < 0 || from >= list.length ) {
		return list;
	}
	const target = Math.max( 0, Math.min( list.length - 1, to ) );
	const [ moved ] = list.splice( from, 1 );
	list.splice( target, 0, moved );
	return list;
}

/**
 * @param {Array} entries Entries.
 * @return {Array<Object>} Entries in reverse order.
 */
export function reverseEntries( entries ) {
	return cleanEntries( entries ).reverse();
}

/**
 * Sort A–Z by the title each entry shows (the album's, else the gallery's), with
 * natural number order ("Day 2" before "Day 10"). Stable for equal titles.
 *
 * @param {Array}    entries Entries.
 * @param {Function} titleOf Entry => shown title.
 * @return {Array<Object>} Entries.
 */
export function sortEntriesByTitle( entries, titleOf ) {
	const collator = new Intl.Collator( undefined, { numeric: true, sensitivity: 'base' } );
	return cleanEntries( entries )
		.map( ( entry, index ) => ( { entry, index, title: String( titleOf( entry ) ?? '' ) } ) )
		.sort( ( a, b ) => collator.compare( a.title, b.title ) || a.index - b.index )
		.map( ( { entry } ) => entry );
}

/**
 * @param {Array}  entries Entries.
 * @param {number} id      Gallery id to remove.
 * @return {Array<Object>} Entries.
 */
export function removeEntry( entries, id ) {
	return cleanEntries( entries ).filter( ( entry ) => entry.id !== Number( id ) );
}

/**
 * Change the album's own title, description or cover for one gallery. The id never
 * changes — replacing a gallery is remove + add.
 *
 * @param {Array}  entries Entries.
 * @param {number} id      Gallery id.
 * @param {Object} patch   Any of `title`, `description`, `cover`, `coverImage`.
 * @return {Array<Object>} Entries.
 */
export function patchEntry( entries, id, patch ) {
	const allowed = {};
	[ 'title', 'description', 'coverImage' ].forEach( ( key ) => {
		if ( undefined !== patch?.[ key ] ) {
			allowed[ key ] = patch[ key ];
		}
	} );
	return cleanEntries(
		cleanEntries( entries ).map( ( entry ) => ( entry.id === Number( id ) ? { ...entry, ...allowed } : entry ) )
	);
}

/**
 * Why a gallery would not show on the page, or '' when it will.
 *
 * Mirrors what the galleries provider drops for a visitor: a deleted gallery, a
 * trashed or unpublished one, one that is itself an album. A row that could not be
 * loaded (`unknown`, see `useAlbumGalleries`) has no problem anyone knows of — only a
 * gallery the server answered without is missing.
 *
 * @param {?Object} row The gallery's REST row (undefined: not found).
 * @return {string} '' | 'missing' | 'album' | a post status.
 */
export function entryProblem( row ) {
	if ( ! row ) {
		return 'missing';
	}
	if ( row.unknown ) {
		return '';
	}
	if ( 'album' === row.kind ) {
		return 'album';
	}
	return 'publish' === row.status ? '' : String( row.status || 'missing' );
}

/**
 * The rows to keep when loading an album's galleries fails: those already loaded,
 * and an `unknown` row for every other id — never a gap, which `entryProblem()`
 * would read as a deleted gallery.
 *
 * @param {Object}        known Gallery id => row, from an earlier load.
 * @param {Array<number>} ids   The album's gallery ids.
 * @return {Object} Gallery id => row.
 */
export function rowsAfterFailure( known, ids ) {
	const rows = {};
	( ids || [] ).forEach( ( id ) => {
		const key = Number( id );
		rows[ key ] = known?.[ key ] || { id: key, unknown: true };
	} );
	return rows;
}

/**
 * A short, human label for `entryProblem()`.
 *
 * @param {string} problem Problem code.
 * @return {string} Label ('' for none).
 */
export function problemLabel( problem ) {
	switch ( problem ) {
		case '':
			return '';
		case 'missing':
			return __( 'Deleted gallery', 'easy-lightbox-wp' );
		case 'album':
			return __( 'An album, not a gallery', 'easy-lightbox-wp' );
		case 'trash':
			return __( 'In the trash — hidden from visitors', 'easy-lightbox-wp' );
		case 'private':
			return __( 'Private — hidden from visitors', 'easy-lightbox-wp' );
		default:
			return __( 'Not published — hidden from visitors', 'easy-lightbox-wp' );
	}
}

/**
 * The title an entry shows: the album's, else the gallery's.
 *
 * @param {Object}  entry Entry.
 * @param {?Object} row   The gallery's REST row.
 * @return {string} Title.
 */
export function shownTitle( entry, row ) {
	const own = String( entry?.title || '' ).trim();
	if ( own ) {
		return own;
	}
	const title = String( row?.title || '' ).trim();
	return title || __( 'Untitled Gallery', 'easy-lightbox-wp' );
}

/**
 * The album's own title for a gallery, from what the author typed: '' — use the
 * gallery's title — when it is blank or the same as the gallery's, so an album never
 * stores a copy that would stop following a rename of the gallery.
 *
 * @param {string}  value Typed title.
 * @param {?Object} row   The gallery's REST row.
 * @return {string} Title to store.
 */
export function ownTitle( value, row ) {
	const typed = String( value ?? '' ).trim();
	return typed === String( row?.title || '' ).trim() ? '' : typed;
}

/**
 * The description an entry shows: the album's, else the gallery's own (its excerpt).
 *
 * @param {Object}  entry Entry.
 * @param {?Object} row   The gallery's REST row.
 * @return {string} Description.
 */
export function shownDescription( entry, row ) {
	const own = String( entry?.description || '' ).trim();
	return own || String( row?.excerpt || '' ).trim();
}

/**
 * Whether the album gave this gallery a cover of its own, rather than following the
 * gallery's first photo.
 *
 * @param {Object} entry Entry.
 * @return {boolean} True for an image of the album's own.
 */
export function hasOwnCover( entry ) {
	return coverImageId( entry?.coverImage ) > 0;
}

/**
 * The cover fields of an attachment, as a gallery row's `cover` carries them.
 *
 * Reads a REST attachment (`source_url`) and the editor's upload result (`url`)
 * alike. The small image is `medium`, the size the REST rows give cards; `large` is
 * what the canvas draws, the size the page serves covers at.
 *
 * @param {?Object} media Attachment.
 * @return {?Object} `{ url, large, width, height }`, or null for no image.
 */
export function imageSource( media ) {
	const type = media?.media_type || media?.type;
	const full = String( media?.source_url || media?.url || '' );
	if ( ! full || ( type && 'image' !== type ) ) {
		return null;
	}
	const sizes = media.media_details?.sizes || {};
	return {
		url: String( sizes.medium?.source_url || full ),
		large: String( sizes.large?.source_url || full ),
		width: Number( media.media_details?.width ) || 0,
		height: Number( media.media_details?.height ) || 0,
	};
}

/**
 * What an entry's cover is drawn from in the editor: the album's own image, else the
 * gallery's own cover (its first photo) — each `{ url, large, width, height }`.
 *
 * @param {Object}  entry    Entry.
 * @param {?Object} row      The gallery's REST row.
 * @param {Object}  [images] Attachment id => `imageSource()`, for the album's own images.
 * @return {?Object} Cover source, or null when the gallery has none.
 */
function coverSource( entry, row, images = {} ) {
	const own = images?.[ coverImageId( entry?.coverImage ) ];
	return own?.url ? own : row?.cover || null;
}

/**
 * The cover URL an entry shows in the editor ({@see coverSource}).
 *
 * Two sizes: the small image (`url`) for thumbnails and strips, and the large one
 * (`large`) wherever a cover fills a box of its own — the album canvas, the Edit
 * Album cards, Gallery Details. The small image is `medium`, at most 300px on its
 * long side, so a portrait's is about 170px wide and turns blurry stretched across
 * a landscape box. A row without `large` falls back to the small image.
 *
 * @param {Object}  entry    Entry.
 * @param {?Object} row      The gallery's REST row.
 * @param {string}  [size]   'url' (small) or 'large'.
 * @param {Object}  [images] Attachment id => `imageSource()`, for the album's own images.
 * @return {string} URL ('' when the gallery has no photo).
 */
export function coverUrl( entry, row, size = 'url', images = {} ) {
	const source = coverSource( entry, row, images );
	return String( ( 'large' === size && source?.large ) || source?.url || '' );
}

/**
 * The "N photos" line.
 *
 * @param {number} count Item count.
 * @return {string} Label.
 */
export function countLabel( count ) {
	const n = Number( count ) || 0;
	/* translators: %s: number of items in the gallery. */
	return sprintf( _n( '%s photo', '%s photos', n, 'easy-lightbox-wp' ), n.toLocaleString() );
}

const PREVIEW_PREFIX = 'gallery-';

/**
 * A cover's MediaItem id in the editor canvas.
 *
 * @param {number} id Gallery id.
 * @return {string} Preview id.
 */
export function previewId( id ) {
	return `${ PREVIEW_PREFIX }${ Number( id ) }`;
}

/**
 * The gallery a canvas cover stands for — the inverse of `previewId()`.
 *
 * @param {Object} item Preview MediaItem.
 * @return {number} Gallery id (0 when the item is not a cover).
 */
export function galleryIdOf( item ) {
	const id = String( item?.id ?? '' );
	const n = id.startsWith( PREVIEW_PREFIX ) ? Number( id.slice( PREVIEW_PREFIX.length ) ) : 0;
	return Number.isInteger( n ) && n > 0 ? n : 0;
}

/**
 * Preview MediaItems for the editor canvas — what the renderer will draw, with any
 * gallery a visitor will not see kept instead of dropped, so the author can find and
 * fix it. Why it is hidden is not the count line's to say: that line can be switched
 * off or shown only on hover, so the canvas marks the cover itself (`useAlbumTiles`).
 * The line keeps the count — none for a deleted gallery or an album, which have no
 * photos of their own to count.
 *
 * Ids are prefixed strings on purpose: the canvas resolves NUMERIC ids as Media
 * Library attachments, and a gallery's post id is not one.
 *
 * @param {Array}  entries  Entries.
 * @param {Object} rows     Gallery id => REST row.
 * @param {Object} [images] Attachment id => `imageSource()`, for the album's own images.
 * @return {Array<Object>} MediaItems.
 */
export function previewItems( entries, rows, images = {} ) {
	return cleanEntries( entries ).map( ( entry ) => {
		const row = rows?.[ entry.id ];
		const problem = entryProblem( row );
		// A password-protected gallery shows visitors only the cover the album chose
		// for it, never its own first photo, so the canvas shows the same.
		const locked = Boolean( row?.protected );
		const own = images?.[ coverImageId( entry.coverImage ) ];
		const ownShape = own?.url ? own : null;
		const shape = locked ? ownShape : coverSource( entry, row, images );
		const width = Number( shape?.width ) || 4;
		const height = Number( shape?.height ) || 3;
		// Every source field carries the large cover: the canvas reads `thumb` first
		// for an item it cannot resolve as an attachment, which a cover never is.
		let src = locked ? String( shape?.large || shape?.url || '' ) || lockedPlaceholderSrc() : '';
		src = src || coverUrl( entry, row, 'large', images ) || placeholderSrc( width, height );
		// An unknown row has no count to give: '' rather than "0 photos"; a locked
		// gallery's count stays behind its password, as on the page.
		const counted = row && ! row.unknown && 'album' !== problem;
		let meta = counted ? countLabel( row.count ) : '';
		if ( locked ) {
			meta = __( 'Password protected', 'easy-lightbox-wp' );
		}

		return {
			id: previewId( entry.id ),
			type: 'image',
			url: src,
			thumb: src,
			full: src,
			width,
			height,
			alt: shownTitle( entry, row ),
			title: shownTitle( entry, row ),
			caption: '',
			// Only the album's own words for a locked gallery; its own stay locked.
			description: locked ? String( entry.description || '' ).trim() : shownDescription( entry, row ),
			meta,
			link: '',
			provider: 'galleries',
			...( locked ? { locked: true } : {} ),
		};
	} );
}
