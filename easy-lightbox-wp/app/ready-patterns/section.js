/**
 * Ready Patterns — what an Album Demo's Insert puts on the page.
 *
 * The server rebuilds the demo's album here and, when the demo has one, sends the
 * demo's section — its heading, text and layout — with a placement of that album
 * where the demo's album stood (`PatternLibrary::insert_album()`, hardened by
 * `Patterns\AlbumSection`). So the page gets what the preview showed. A section is
 * used only if it really holds the new album; otherwise, and for a demo with no
 * section, the album is placed alone, as Insert always did.
 *
 * Nothing here judges the tier. The server judges the section as it judges the
 * album and its galleries (`PatternLibrary::section_refused()`) and refuses the
 * whole demo, before anything is saved, when any of it is something this build
 * could not have made — so a section that reaches the editor is one it may place.
 */

/** The gallery block; a placement of a saved album is one holding only `ref`. */
const BLOCK = 'shaped-gallery/gallery';

/**
 * Whether a block tree holds a placement of an album, at any depth.
 *
 * @param {Array<Object>} blocks Parsed blocks.
 * @param {number}        album  Album post id.
 * @return {boolean} Whether it does.
 */
export function placesAlbum( blocks, album ) {
	return ( Array.isArray( blocks ) ? blocks : [] ).some(
		( block ) =>
			( BLOCK === block?.name && Number( block.attributes?.ref ) === album ) ||
			placesAlbum( block?.innerBlocks, album )
	);
}

/**
 * The blocks an Insert places.
 *
 * @param {?string}  content          The section the server sent ('' or absent: none).
 * @param {number}   album            The album the server made.
 * @param {Object}   deps
 * @param {Function} deps.parse       `@wordpress/blocks` parse.
 * @param {Function} deps.createBlock `@wordpress/blocks` createBlock.
 * @return {Array<Object>} Blocks.
 */
export function insertedBlocks( content, album, { parse, createBlock } ) {
	const section = 'string' === typeof content && content ? parse( content ) : [];

	return placesAlbum( section, album ) ? section : [ createBlock( BLOCK, { ref: album } ) ];
}
