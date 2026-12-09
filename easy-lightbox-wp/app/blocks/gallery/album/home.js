/**
 * Whether a placement edits the album it shows, or only shows it.
 *
 * A placement used to open the album's own toolbar and settings panels on every
 * page, all writing to the saved album. They look like the block's own, so a user
 * who placed an album with "Use a Saved Album" and set Columns to 2 for that page
 * changed every page that shows it. Now the album's settings open in place only on
 * its home — the page it was made on, with Add Galleries, an Album Demo's Insert or
 * Make a Copy (`Rest\AlbumHome`, read from the album as `shaped_gallery_home`).
 * Anywhere else the placement shows the album without its settings, with the ways to
 * the album itself: Edit Original, Make a Copy and Replace Album.
 *
 * A site template is the exception: it cannot carry the album's changes, so they
 * save from core's own panel, which lists the album as a thing of its own to save.
 * There the album stays editable, as before.
 */

/** The album's REST field naming its home page. */
export const HOME_FIELD = 'shaped_gallery_home';

/**
 * Whether the post being edited is the album's home: the album was made here, with
 * Add Galleries, an Album Demo's Insert or Make a Copy, so this page owns it.
 *
 * An owned album needs none of the ways to another album: it is the original, edited
 * right here, so Edit Original would open a second editor on the same thing, and
 * Replace Album would leave the album made for this page shown nowhere. Those belong
 * to an album this page borrows (Use a Saved Album).
 *
 * @param {Object} args
 * @param {*}      args.home   The album's home page id (`shaped_gallery_home`).
 * @param {*}      args.postId The post being edited (`getCurrentPostId()`).
 * @return {boolean} Whether this page owns the album.
 */
export function isHome( { home, postId } ) {
	const page = Number( postId );
	return Number.isInteger( page ) && page > 0 && Number( home ) === page;
}

/**
 * @param {Object}  args
 * @param {boolean} args.album   Whether the placed post is an album (a gallery's
 *                               placement is always read-only).
 * @param {*}       args.home    The album's home page id (`shaped_gallery_home`).
 * @param {*}       args.postId  The post being edited (`getCurrentPostId()`).
 * @param {boolean} args.carries Whether that post carries album changes
 *                               (`carriesAlbumEdits()`); false in a site template.
 * @return {boolean} Whether the placement edits the album here.
 */
export function editsHere( { album, home, postId, carries } ) {
	if ( ! album ) {
		return false;
	}
	if ( ! carries ) {
		return true;
	}
	return isHome( { home, postId } );
}
