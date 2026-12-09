/**
 * Ready Patterns — which of an album's galleries the preview frame shows.
 *
 * Opening a cover inside an Album Demo reloads the frame on one gallery, and the
 * drawer's footer then pages through the album's galleries instead of the demos.
 * The frame is another origin, sandboxed, so its address cannot be read: the
 * drawer asks after each load (`ASK`) and the page answers (`ANSWER`). The
 * answering half is not in this plugin: it runs on the SERVING site, which builds
 * the demos with ShapedGallery Pro — Pro's `Frontend\AlbumPreviewBridge` — so these
 * names mirror Pro's and must stay identical to them. A free site only ever asks.
 *
 * The answer comes from a page this site did not author, so nothing in it is
 * taken on trust: the numbers must describe a real position, and a link is kept
 * only when it stays on the demo's own site, over http(s).
 */

/** The drawer's question. Mirrors Pro's `AlbumPreviewBridge::ASK`. */
export const ASK = 'shaped-gallery:album-where';

/** The page's answer. Mirrors Pro's `AlbumPreviewBridge::ANSWER`. */
export const ANSWER = 'shaped-gallery:album-here';

/** More galleries than any album holds; an answer past it is not believed. */
const MOST_GALLERIES = 10000;

/**
 * A link from the frame, kept only when it stays on the previewed demo's site.
 *
 * @param {*}      href       Link the frame sent.
 * @param {string} previewUrl The demo's own URL.
 * @return {string} The absolute link, or '' when it is not one to follow.
 */
export function sameSiteLink( href, previewUrl ) {
	if ( 'string' !== typeof href || '' === href ) {
		return '';
	}

	try {
		const url = new URL( href );
		const base = new URL( previewUrl );
		return ( 'https:' === url.protocol || 'http:' === url.protocol ) && url.origin === base.origin
			? url.href
			: '';
	} catch ( error ) {
		return '';
	}
}

/**
 * Where the frame is, from its answer's `gallery`.
 *
 * @param {*}      gallery    The answer's `gallery`: null on the album's covers.
 * @param {string} previewUrl The demo's own URL.
 * @return {{position: number, total: number, prev: string, next: string}|null}
 *         The open gallery, or null when the frame shows no gallery (or says
 *         nothing believable).
 */
export function readPlace( gallery, previewUrl ) {
	if ( ! gallery || 'object' !== typeof gallery ) {
		return null;
	}

	const { position, total } = gallery;
	if (
		! Number.isInteger( position ) ||
		! Number.isInteger( total ) ||
		1 > position ||
		total < position ||
		MOST_GALLERIES < total
	) {
		return null;
	}

	return {
		position,
		total,
		prev: 1 < position ? sameSiteLink( gallery.prev, previewUrl ) : '',
		next: position < total ? sameSiteLink( gallery.next, previewUrl ) : '',
	};
}
