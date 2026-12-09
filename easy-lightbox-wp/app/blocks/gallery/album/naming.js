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
