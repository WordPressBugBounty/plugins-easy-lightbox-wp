/**
 * What was already saved when an album add stops part way.
 *
 * Adding galleries to an album is several requests, and the early ones change the
 * site: a gallery made in the window is created. When a later request fails, the
 * album windows and the dashboard must not say "Nothing was changed" — a user who
 * then closed the window would believe the galleries unmade. This is the one
 * wording of what is already done, for every place an add can fail.
 *
 * ShapedGallery Pro's helper (§26), less its sentence about pages updated to show a
 * gallery taken from them: this build has no page galleries to take.
 *
 * Pure: a count in, a sentence (or nothing) out.
 */
import { _n, sprintf } from '@wordpress/i18n';

/**
 * How the user carries on, said after what was saved.
 *
 * - `retry` — the window is still open, and its Retry adds what was saved without
 *   saving it again;
 * - `create` — the dashboard's Create Album dialog is still open, and creating the
 *   album again uses what was saved;
 * - `list` — the dashboard reloaded its list, where the saved galleries now are;
 * - `none` — the caller's own sentence already says what to do.
 *
 * @typedef {'retry'|'create'|'list'|'none'} SavedNext
 */

/**
 * The sentence(s) for galleries already saved by an add that did not finish.
 *
 * @param {number}    saved Galleries saved by this add (made in the window).
 * @param {SavedNext} next  What the user does next.
 * @return {string} The note, or '' when nothing was saved.
 */
export function savedNote( saved, next = 'retry' ) {
	const count = Math.max( 0, Math.floor( Number( saved ) || 0 ) );
	if ( ! count ) {
		return '';
	}

	const parts = [
		sprintf(
			/* translators: %d: number of galleries. */
			_n(
				'%d gallery was already saved as a reusable gallery.',
				'%d galleries were already saved as reusable galleries.',
				count,
				'easy-lightbox-wp'
			),
			count
		),
	];

	if ( 'retry' === next ) {
		parts.push(
			_n(
				'Retry adds it to the album without saving it again.',
				'Retry adds them to the album without saving them again.',
				count,
				'easy-lightbox-wp'
			)
		);
	} else if ( 'create' === next ) {
		parts.push(
			_n(
				'Create Album again uses it without saving it again.',
				'Create Album again uses them without saving them again.',
				count,
				'easy-lightbox-wp'
			)
		);
	} else if ( 'list' === next ) {
		parts.push(
			_n(
				'It is in the list now: select it and add it to the album again.',
				'They are in the list now: select them and add them to the album again.',
				count,
				'easy-lightbox-wp'
			)
		);
	}

	return parts.join( ' ' );
}
