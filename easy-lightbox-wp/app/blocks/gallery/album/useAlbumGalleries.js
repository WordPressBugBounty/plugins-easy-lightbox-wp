/**
 * What each of an album's galleries is right now: title, description, count,
 * status, cover and photos — loaded by id, never stored on the album.
 *
 * A gallery is missing only when the server ANSWERED and left it out. When the load
 * itself fails (a dropped connection, or a user who may edit the album but not list
 * galleries), every gallery not already known gets an `unknown` row, so nothing is
 * labelled "Deleted gallery" or loses its tools on a guess.
 *
 * Given the album's own id, the album's row comes back in the same request
 * (`albumRow`), kept apart from the galleries': it says whether the album is an
 * Album Demo's insert (`sample`), which is what `SampleNotice` asks. An empty album
 * asks nothing, so it has no row.
 */
import { useSelect } from '@wordpress/data';
import { useCallback, useEffect, useState } from '@wordpress/element';
import { fetchGalleriesById } from './api';
import { rowsAfterFailure } from './entries';

/**
 * @param {Array<number>} ids       Gallery ids.
 * @param {number}        [albumId] The album's own post id, to read its row too.
 * @return {{rows: Object, albumRow: ?Object, loading: boolean, error: boolean, refresh: Function}} Rows by id.
 */
export default function useAlbumGalleries( ids, albumId = 0 ) {
	const key = ( ids || [] ).join( ',' );
	const self = Number( albumId ) > 0 && ! ( ids || [] ).map( Number ).includes( Number( albumId ) ) ? Number( albumId ) : 0;
	const [ version, setVersion ] = useState( 0 );
	const [ state, setState ] = useState( { rows: {}, albumRow: null, loading: !! key, error: false } );

	// Coming back from editing a gallery (core's in-editor navigation changes the
	// current post) re-reads, so a renamed gallery shows its new name.
	const currentPostId = useSelect( ( select ) => select( 'core/editor' )?.getCurrentPostId?.() ?? 0, [] );

	useEffect( () => {
		let live = true;
		if ( ! key ) {
			setState( { rows: {}, albumRow: null, loading: false, error: false } );
			return undefined;
		}

		const wanted = key.split( ',' ).map( Number );
		setState( ( previous ) => ( { ...previous, loading: true, error: false } ) );
		fetchGalleriesById( self ? [ ...wanted, self ] : wanted )
			.then( ( items ) => {
				if ( ! live ) {
					return;
				}
				const rows = {};
				let albumRow = null;
				items.forEach( ( row ) => {
					if ( self && Number( row.id ) === self ) {
						albumRow = row;
					} else {
						rows[ Number( row.id ) ] = row;
					}
				} );
				setState( { rows, albumRow, loading: false, error: false } );
			} )
			.catch( () => {
				if ( live ) {
					setState( ( previous ) => ( {
						rows: rowsAfterFailure( previous.rows, wanted ),
						albumRow: previous.albumRow,
						loading: false,
						error: true,
					} ) );
				}
			} );

		return () => {
			live = false;
		};
	}, [ key, self, version, currentPostId ] );

	const refresh = useCallback( () => setVersion( ( v ) => v + 1 ), [] );

	return { ...state, refresh };
}
