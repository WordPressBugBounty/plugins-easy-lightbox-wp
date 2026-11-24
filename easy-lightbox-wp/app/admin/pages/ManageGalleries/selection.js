/**
 * What a selection on Galleries & Albums holds, and what it may do (§26).
 *
 * ShapedGallery Pro's module, less its page-gallery rows: a row is a saved gallery or
 * album, keyed by its post id. An album cannot go inside an album, so the album
 * actions (Create Album, and Pro's Add to Album) are offered only while every ticked
 * row is a gallery.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Count the ticked rows by kind.
 *
 * @param {Array}       rows REST rows on screen.
 * @param {Set<number>} keys Ticked post ids.
 * @return {{galleries: number, albums: number, ids: Array<number>, canAlbum: boolean}} Summary;
 *         `ids` in the order the rows are listed.
 */
export function summarize( rows, keys ) {
	const out = { galleries: 0, albums: 0, ids: [], canAlbum: false };

	( rows || [] ).forEach( ( row ) => {
		const id = Number( row?.id );
		if ( ! keys?.has( id ) ) {
			return;
		}
		out.ids.push( id );
		if ( 'album' === row.kind ) {
			out.albums++;
		} else {
			out.galleries++;
		}
	} );

	out.canAlbum = out.galleries > 0 && 0 === out.albums;
	return out;
}

/**
 * The selection with its albums unticked.
 *
 * @param {Array}       rows REST rows on screen.
 * @param {Set<number>} keys Ticked post ids.
 * @return {Set<number>} Ticked ids, galleries only.
 */
export function withoutAlbums( rows, keys ) {
	const albums = new Set( ( rows || [] ).filter( ( row ) => 'album' === row.kind ).map( ( row ) => Number( row.id ) ) );
	return new Set( [ ...( keys || [] ) ].filter( ( id ) => ! albums.has( id ) ) );
}

/**
 * "2 galleries, 1 album selected", in whichever words fit.
 *
 * @param {number} galleries Ticked galleries.
 * @param {number} albums    Ticked albums.
 * @return {string} Label.
 */
export function selectionLabel( galleries, albums ) {
	if ( galleries && albums ) {
		return sprintf(
			/* translators: 1: "2 galleries", 2: "1 album". */
			__( '%1$s, %2$s selected', 'easy-lightbox-wp' ),
			/* translators: %d: number of selected galleries. */
			sprintf( _n( '%d gallery', '%d galleries', galleries, 'easy-lightbox-wp' ), galleries ),
			/* translators: %d: number of selected albums. */
			sprintf( _n( '%d album', '%d albums', albums, 'easy-lightbox-wp' ), albums )
		);
	}
	return albums
		? /* translators: %d: number of selected albums. */
		sprintf( _n( '%d album selected', '%d albums selected', albums, 'easy-lightbox-wp' ), albums )
		: /* translators: %d: number of selected galleries. */
		sprintf( _n( '%d gallery selected', '%d galleries selected', galleries, 'easy-lightbox-wp' ), galleries );
}
