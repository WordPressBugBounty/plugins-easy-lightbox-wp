/**
 * The small labels under a row's title.
 *
 * ShapedGallery Pro's `trashChips()`, less the chips Pro builds from its page
 * galleries (the albums holding a trashed gallery, the pages placing it): this build
 * keeps no such record, so a trashed row says the one thing every site knows.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * A trashed row's chips: how long until WordPress deletes it for good — a warning in
 * its last three days, none when the server does not know (the site keeps no Trash
 * time for it). WordPress's own delete asks no one, so the row is where that gets
 * said.
 *
 * @param {Object} row Trash row (`purgeDays` from the server).
 * @return {Array<{key: string, text: string, tone: string}>} Chips.
 */
export function trashChips( row ) {
	if ( undefined === row?.purgeDays || null === row.purgeDays ) {
		return [];
	}

	const days = Math.max( 0, Number( row.purgeDays ) || 0 );
	const text = days
		? sprintf(
			/* translators: %d: number of days. */
			_n( 'Deleted permanently in %d day', 'Deleted permanently in %d days', days, 'easy-lightbox-wp' ),
			days
		)
		: __( 'Deleted permanently today', 'easy-lightbox-wp' );

	return [ { key: 'purge', text, tone: days <= 3 ? 'warn' : 'muted' } ];
}
