/**
 * A placed album's changes, carried by the page that places it.
 *
 * A placement edits the saved album it shows. Written as edits of the album post,
 * core counted them as a second thing to save: a draft page's Publish button
 * turned into "Save" and saving said "Site updated.". So on a page they are an
 * edit of the PAGE instead — its `shaped_gallery_albums` field, keyed by album id —
 * and the page's own Save draft / Publish / Update saves them
 * (`Rest\AlbumEdits` writes them to the album). They join the page's undo too.
 *
 * A save's response gives the field back as each placed album now stands
 * (`content`, `title`, `modified_gmt`), so the placement shows the saved album
 * straight away; a pending change is told from that by its `base`.
 *
 * Pure: the editor wiring is ReferenceEdit's.
 */

/** The page's REST field (`Rest\AlbumEdits::FIELD`). */
export const FIELD = 'shaped_gallery_albums';

/**
 * Whether the post being edited carries album changes: one of the post types the
 * server registered the field on. A site template is not, and its placements
 * save the album as before.
 *
 * @param {?string}       postType  The edited post's type.
 * @param {Array<string>} hostTypes `shaped_gallery_data.albumHostTypes`.
 * @return {boolean} Whether it does.
 */
export function carriesAlbumEdits( postType, hostTypes ) {
	return 'string' === typeof postType && Array.isArray( hostTypes ) && hostTypes.includes( postType );
}

/**
 * The album as the placement shows it: the editor's copy, with the page's change
 * laid over it.
 *
 * A pending change (it has a `base`) always shows. What a save handed back shows
 * only while it is newer than the editor's copy of the album: once that copy has
 * caught up, or the album has since changed elsewhere, the copy is the truth.
 *
 * @param {?Object} edited The album as core-data has it (`getEditedEntityRecord`).
 * @param {?Object} change `shaped_gallery_albums[ id ]` of the page.
 * @return {?Object} The album as shown.
 */
export function withChange( edited, change ) {
	if ( ! edited || ! change || 'object' !== typeof change ) {
		return edited;
	}

	const pending = 'string' === typeof change.base;
	const newer = 'string' === typeof change.modified_gmt && change.modified_gmt > String( edited.modified_gmt || '' );
	if ( ! pending && ! newer ) {
		return edited;
	}

	const shown = { ...edited };
	if ( 'string' === typeof change.title ) {
		shown.title = change.title;
	}
	if ( 'string' === typeof change.content ) {
		// The blocks are parsed from this content, not core-data's cached ones.
		shown.content = change.content;
		delete shown.blocks;
	}
	if ( newer ) {
		shown.modified_gmt = change.modified_gmt;
	}
	return shown;
}

/**
 * Whether a save handed back a name the editor's copy of the album does not have,
 * at the version that copy already holds.
 *
 * `Core\AlbumNaming` renames an album after its page's title without moving the
 * album's version, so {@see withChange} — which trusts a save's response only while
 * it is newer — cannot tell that name from a stale one. The copy is read again
 * instead (`useAlbumSync`), and the server settles which name is current.
 *
 * @param {?Object} edited The album as core-data has it (`getEditedEntityRecord`).
 * @param {?Object} change `shaped_gallery_albums[ id ]` of the page.
 * @return {boolean} Whether the copy should be read again.
 */
export function renamedOnSave( edited, change ) {
	if ( ! edited || ! change || 'object' !== typeof change || 'string' === typeof change.base ) {
		return false;
	}

	return (
		'string' === typeof change.modified_gmt &&
		change.modified_gmt === String( edited.modified_gmt || '' ) &&
		'string' === typeof change.title &&
		change.title !== String( edited.title ?? '' )
	);
}

/**
 * The page's field after one more change to an album.
 *
 * Only the page's own edits are carried forward — not what a save handed back.
 * The first change to an album records the version it was made from (`base`),
 * which the server checks the album against.
 *
 * @param {?Object} edits The field as the page has edited it (`getPostEdits()`).
 * @param {number}  id    Album id.
 * @param {Object}  patch `{ content }` and/or `{ title }`.
 * @param {string}  base  The album's version as the editor shows it.
 * @return {Object} The field.
 */
export function withAlbumChange( edits, id, patch, base ) {
	const all = edits && 'object' === typeof edits ? edits : {};
	const own = all[ id ] && 'object' === typeof all[ id ] ? all[ id ] : {};

	return {
		...all,
		[ id ]: { ...own, ...patch, base: 'string' === typeof own.base ? own.base : String( base || '' ) },
	};
}

/**
 * The newer of two REST versions (`modified_gmt`), '' when neither is known.
 *
 * @param {?string} a Version.
 * @param {?string} b Version.
 * @return {string} The newer.
 */
export function newerVersion( a, b ) {
	const first = 'string' === typeof a ? a : '';
	const second = 'string' === typeof b ? b : '';
	return first > second ? first : second;
}
