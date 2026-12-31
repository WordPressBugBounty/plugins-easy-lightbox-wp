/**
 * Names made from a page title — "Summer album" for an album started on the page
 * "Summer". The JS twin of `Core\AlbumNaming::name_after()` on the PHP side, which
 * renames the album after the page's title when the page is saved.
 */
import { sprintf } from '@wordpress/i18n';

/**
 * Escape text for use inside a regular expression.
 *
 * @param {string} text Text.
 * @return {string} Escaped text.
 */
const escapeRegExp = ( text ) => text.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

/**
 * A name after a page title: the template filled with the title — unless the title
 * already holds the template's word, anywhere ("Summer Album", "Album 2026"), which
 * is then the name as typed. Adding the word again would read "Album 2026 album",
 * which looks like the plugin renamed what the user typed. Only the whole word
 * counts: "Albums" and "Photoalbum" still get it.
 *
 * @param {string} title    Page title.
 * @param {string} template Translated template with one `%s`, e.g. "%s album".
 * @return {string} Name ('' for an empty title).
 */
export function nameAfterTitle( title, template ) {
	const base = String( title || '' ).trim();
	if ( ! base ) {
		return '';
	}

	const word = sprintf( template, '' ).trim();
	// Not preceded or followed by a letter or digit: a whole word, punctuation aside.
	if ( word && new RegExp( `(?<![\\p{L}\\p{N}])${ escapeRegExp( word ) }(?![\\p{L}\\p{N}])`, 'iu' ).test( base ) ) {
		return base;
	}

	return sprintf( template, base );
}

/**
 * The name a new album is made with, and whether it is the user's own.
 *
 * Add Galleries' Album Details offers the page's name (`given`) as a placeholder.
 * Left empty, or typed out as that very name, the album takes the page's name and
 * keeps up with the page's title. Anything else typed is the album's own, which the
 * page never renames (`Core\AlbumNaming::settle_new()`).
 *
 * @param {string} typed What was typed into the name field.
 * @param {string} given The name the page gives ("Summer album", "Untitled Album").
 * @return {{title: string, own: boolean}} The name to save, and whether it is the user's.
 */
export function newAlbumName( typed, given ) {
	const name = String( typed || '' ).trim();

	return '' !== name && name !== given ? { title: name, own: true } : { title: given, own: false };
}

/**
 * The name an existing album is renamed to, or null when it keeps its own.
 *
 * Compared trimmed, so a stray space typed or deleted at either end is no rename:
 * an untouched name must never write the album's title, which would stop it
 * following its page ({@see AlbumNaming::follows()}). An emptied field is a rename
 * to no name, as core's own title field allows; the album then reads as
 * "Untitled Album" in the editor and "Back to album" for visitors.
 *
 * @param {string} typed  What the field holds.
 * @param {string} stored The album's name as stored, entities decoded.
 * @return {?string} The new name, trimmed, or null.
 */
export function renamedTo( typed, stored ) {
	const name = String( typed ?? '' ).trim();
	return name === String( stored ?? '' ).trim() ? null : name;
}
