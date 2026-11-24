/**
 * A locked tile: a tile whose content is behind a password (an album's locked
 * gallery), as the editor preview draws it.
 *
 * The mirror of `LayoutRenderer::locked_placeholder_src()` and `::lock_badge()`, so
 * the canvas and the page draw the same still and the same badge. The tile itself
 * never shows the gallery's own photos: only a cover the album chose, or this.
 */

/**
 * The lock glyph (`@wordpress/icons` "lock", a 24-unit box). The mirror of
 * `LayoutRenderer::LOCK_PATH`.
 *
 * @type {string}
 */
export const LOCK_PATH =
	'M17 10h-1.2V7c0-2.1-1.7-3.8-3.8-3.8-2.1 0-3.8 1.7-3.8 3.8v3H7c-.6 0-1 .4-1 1v8c0 .6.4 1 1 1h10c.6 0 1-.4 1-1v-8c0-.6-.4-1-1-1zm-2.8 0H9.8V7c0-1.2 1-2.2 2.2-2.2s2.2 1 2.2 2.2v3z';

/**
 * PHP's `rawurlencode()`: `encodeURIComponent()` leaves `!'()*` alone, which PHP
 * encodes, and the drawing below uses parentheses.
 *
 * @param {string} value Text.
 * @return {string} Encoded text.
 */
function rawUrlEncode( value ) {
	return encodeURIComponent( value ).replace( /[!'()*]/g, ( char ) => `%${ char.charCodeAt( 0 ).toString( 16 ).toUpperCase() }` );
}

/**
 * The still of a locked tile with no picture it may show: a soft gradient with a
 * faint lock. One fixed 4:3 drawing, sliced to fill whatever box the layout gives
 * it, so the lock stays centred on a square or a tall tile alike.
 *
 * @return {string} A `data:image/svg+xml` URL, byte for byte the renderer's.
 */
export function lockedPlaceholderSrc() {
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">' +
		'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#50575e"/><stop offset="1" stop-color="#1d2327"/></linearGradient></defs>' +
		'<rect width="400" height="300" fill="url(#g)"/>' +
		`<path transform="translate(170 120) scale(2.5)" fill="#fff" fill-opacity=".3" d="${ LOCK_PATH }"/>` +
		'</svg>';

	return `data:image/svg+xml,${ rawUrlEncode( svg ) }`;
}
