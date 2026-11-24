/**
 * First-frame source for a poster-less video.
 *
 * A `<video preload="metadata">` with no `poster` is not guaranteed to paint
 * anything: metadata is enough to size the element, not to decode a frame, so the
 * tile can sit there as an empty black box. A `#t=` media fragment makes the browser
 * seek to that time and paint the frame it lands on, which is what gives the tile a
 * still. 0.1s rather than 0 dodges the all-black opening frame most encoders emit.
 *
 * §18: the three surfaces that draw a poster-less video — the editor preview, the
 * media manager's thumbnails, and `LayoutRenderer::first_frame_src()` on the front
 * end — all go through this one rule, so they show the SAME frame.
 */

/** @type {string} The seek offset appended to a poster-less video source. */
export const FIRST_FRAME_FRAGMENT = '#t=0.1';

/**
 * Providers whose `url`/`full` is an iframe player PAGE rather than a media file.
 * The mirror of the provider keys in `EmbedUrl::HOSTS` (src/Render/EmbedUrl.php) and of
 * `EMBED_PARAMS` in `app/frontend/embeds.js` — keep the three in sync.
 *
 * @type {string[]}
 */
export const EMBED_PROVIDERS = [ 'youtube' ];

/**
 * Fill of the placeholder still — a neutral dark the play badge still reads on.
 * The mirror of `LayoutRenderer::PLACEHOLDER_FILL`.
 *
 * @type {string}
 */
export const PLACEHOLDER_FILL = '#2c3338';

/**
 * The still drawn for a tile with nothing it may show — an album cover whose
 * gallery is empty, or holds only a video without a poster.
 *
 * A flat SVG at the item's own ratio, so every layout sizes it exactly as it would
 * the real still. Byte-for-byte the mirror of `LayoutRenderer::placeholder_src()`,
 * so the editor and the page draw the same thing: `encodeURIComponent()` and PHP's
 * `rawurlencode()` agree on every character the markup below uses. ShapedGallery
 * Pro's function (§26).
 *
 * @param {number|string} width  Intrinsic width (4 when missing).
 * @param {number|string} height Intrinsic height (3 when missing).
 * @return {string} A `data:image/svg+xml` URL.
 */
export function placeholderSrc( width, height ) {
	const w = Math.trunc( Number( width ) ) > 0 ? Math.trunc( Number( width ) ) : 4;
	const h = Math.trunc( Number( height ) ) > 0 ? Math.trunc( Number( height ) ) : 3;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ w } ${ h }"><rect width="${ w }" height="${ h }" fill="${ PLACEHOLDER_FILL }"/></svg>`;

	return `data:image/svg+xml,${ encodeURIComponent( svg ) }`;
}

/**
 * Whether a MediaItem is drawn as a frame of the video file itself rather than as
 * an `<img>`: a video, with no poster, that is a real file.
 *
 * Mirrors the `$is_video && ! $has_poster && $playable` branch of
 * `LayoutRenderer::render_item()` (§18) — an embed must never take this path, since
 * its source is HTML and paints nothing in a `<video>`.
 *
 * @param {Object} item MediaItem.
 * @return {boolean} Whether the item draws its own first frame.
 */
export function showsFirstFrame( item ) {
	return !! item && 'video' === item.type && ! item.poster && ! EMBED_PROVIDERS.includes( item.provider );
}

/**
 * @param {string} src Video file URL.
 * @return {string} The URL with a seek fragment appended, unchanged when it already carries one.
 */
export function firstFrameSrc( src ) {
	if ( ! src || src.includes( '#' ) ) {
		return src || '';
	}

	return `${ src }${ FIRST_FRAME_FRAGMENT }`;
}
