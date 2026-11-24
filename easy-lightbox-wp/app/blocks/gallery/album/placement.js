/**
 * What a placement (`{ ref }`) can show once its saved post has been asked for.
 *
 * Only a post that is really gone may be called gone. The editor reads the post with
 * `context=edit`, which needs the right to edit it — and saved galleries and albums
 * are administrators' by default — so an editor who may edit the PAGE is refused the
 * post its block places. Calling that "deleted" put Remove Block in front of someone
 * looking at a gallery that visitors still see.
 */

export const READY = 'ready';
export const GONE = 'gone';
export const DENIED = 'denied';
export const FAILED = 'failed';

/**
 * @param {Object}  args
 * @param {?Object} args.record The saved post's entity record, if it loaded.
 * @param {?Object} args.saved  The gallery block found in it, if any.
 * @param {?Object} args.error  The REST error the load failed with, if it did.
 * @return {string} READY | GONE | DENIED | FAILED.
 */
export function placementState( { record, saved, error } ) {
	if ( record && saved ) {
		return READY;
	}

	if ( record ) {
		// Loaded, but there is no gallery in it any more.
		return GONE;
	}

	if ( ! error ) {
		return GONE;
	}

	// Two shapes. core-data asks for the post with `parse: false`, so a refusal or a
	// 404 arrives as the raw `Response` (its `status`, no body read); a parsed REST
	// error carries `code` and `data.status`; a dropped connection is `fetch_error`.
	const code = String( error.code || '' );
	const status = Number( error.data?.status ?? error.status ) || 0;

	if ( 403 === status || code.startsWith( 'rest_forbidden' ) || 'rest_cannot_read' === code ) {
		return DENIED;
	}

	// A missing route is this site's REST API, not the post: say so, don't call it gone.
	if ( 'rest_post_invalid_id' === code || ( 404 === status && 'rest_no_route' !== code ) ) {
		return GONE;
	}

	return FAILED;
}
