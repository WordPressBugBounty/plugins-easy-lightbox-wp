/**
 * The editor's copy of a placed album catches up with the saved one.
 *
 * After the page saves: the page's save writes the placement's changes to the
 * album, and can rename it (`Core\AlbumNaming`); its response hands back each placed
 * album as it now stands (`pendingAlbums.js`), which the placement shows at once.
 * The editor's own copy of the album post is still the one it loaded, though — and
 * it is what Edit Original opens, where a save from that stale copy would put the
 * old album back. So when a save hands back a newer album, the full post is read
 * once and laid over the copy (`useAlbumSync`). So too when it hands back the same
 * version under another name: the page's title renamed the album without moving its
 * version (`renamedOnSave()`), and until the copy is read the placement keeps the
 * old name.
 *
 * After the user comes back to the tab: a read-only placement (`home.js`) is
 * changed only elsewhere — Edit Original opens in a new tab when the editor started
 * on a new post (`navigate.js`) — and nothing would read it again before a reload,
 * so it kept showing the album as it was (`useCatchUpOnReturn`).
 *
 * Both lay the fresh post over the copy rather than invalidating it: an
 * invalidated record reads as unresolved, and the block would flash its spinner.
 */
import apiFetch from '@wordpress/api-fetch';
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';
import { galleryPostType } from './kinds';
import { renamedOnSave } from './pendingAlbums';

/**
 * Read a saved gallery or album afresh and lay it over the editor's copy.
 *
 * @param {Object} registry Data registry.
 * @param {number} id       Post id.
 * @return {Promise<void>} Settles once read (rejects when the read fails).
 */
function readSaved( registry, id ) {
	const type = galleryPostType();
	const baseURL = registry.select( coreStore ).getEntityConfig?.( 'postType', type )?.baseURL;
	if ( ! baseURL ) {
		return Promise.resolve();
	}

	return apiFetch( { path: addQueryArgs( `${ baseURL }/${ id }`, { context: 'edit' } ) } ).then( ( fresh ) => {
		if ( Number( fresh?.id ) === id ) {
			registry.dispatch( coreStore ).receiveEntityRecords( 'postType', type, [ fresh ], undefined, false );
		}
	} );
}

/**
 * @param {number}  id     The placed album's post id.
 * @param {?Object} change `shaped_gallery_albums[ id ]` of the page.
 */
export default function useAlbumSync( id, change ) {
	const registry = useRegistry();
	const pending = 'string' === typeof change?.base;
	const version = pending ? '' : String( change?.modified_gmt || '' );
	const title = ! pending && 'string' === typeof change?.title ? change.title : null;

	useEffect( () => {
		if ( ! id || ! version ) {
			return;
		}

		const store = registry.select( coreStore );
		const record = store.getEntityRecord( 'postType', galleryPostType(), id );
		if ( ! record ) {
			return;
		}

		const behind = String( record.modified_gmt || '' ) < version;
		const renamed = renamedOnSave( store.getEditedEntityRecord( 'postType', galleryPostType(), id ), { modified_gmt: version, title } );
		if ( ! behind && ! renamed ) {
			return;
		}

		readSaved( registry, id )
			// The placement already shows the saved album from the save's response;
			// only Edit Original's copy is late, and the next load reads it.
			.catch( () => {} );
	}, [ id, version, title, registry ] );
}

/**
 * Read a read-only placement's post again each time the user comes back to the tab.
 *
 * Tab switches only (`visibilitychange`): `focus` also fires every time focus
 * crosses between the sidebar and the canvas iframe.
 *
 * @param {number}    id         The placed post's id.
 * @param {boolean}   enabled    Whether the placement is read-only.
 * @param {?Function} [onReturn] Also run on coming back (the covers' galleries).
 */
export function useCatchUpOnReturn( id, enabled, onReturn = null ) {
	const registry = useRegistry();

	useEffect( () => {
		if ( ! id || ! enabled ) {
			return undefined;
		}

		const onVisible = () => {
			if ( 'visible' !== document.visibilityState ) {
				return;
			}
			// A failed read leaves the album as shown; the next return tries again.
			readSaved( registry, id ).catch( () => {} );
			if ( onReturn ) {
				onReturn();
			}
		};

		document.addEventListener( 'visibilitychange', onVisible );
		return () => document.removeEventListener( 'visibilitychange', onVisible );
	}, [ id, enabled, onReturn, registry ] );
}
