/**
 * Add Galleries' All · Saved · On Pages pills — ShapedGallery Pro's, with On
 * Pages locked (§26, `albumPageGalleries`).
 *
 * Pro lists two sources here: reusable galleries, and the galleries built with the
 * block inside pages, which it makes reusable when they are added. That second half
 * is server code this build does not have (`PageGalleries`, `PageGalleryPromoter`),
 * so On Pages is drawn where Pro draws it, as a `ProLock` pill: focusable, a PRO
 * pill, the map's upgrade card on hover, focus or click. It filters nothing and has
 * no count — counting page galleries is that same server code.
 *
 * With one source, All and Saved list the same galleries; both stay so the window
 * reads as Pro's does, and a site that upgrades finds the pills where it left them.
 * A count not known yet (the first answer is still loading) is a placeholder bar,
 * not a 0: the pill keeps its name and stays usable, and the list never reads as
 * empty before it has said so.
 */
import { __, _x } from '@wordpress/i18n';
import { ProPill, useProLock } from '@shaped-gallery/components/pro';
import { FEATURE } from '@shaped-gallery/components/pro/features';

/** The working filters, in the order the pills show them. */
export const FILTERS = [ 'all', 'saved' ];

/**
 * @param {Object}   props
 * @param {string}   props.value    Current filter (`FILTERS`).
 * @param {number}   props.count    Reusable galleries on the site, whatever the search.
 * @param {boolean}  props.pending  Whether that count is not known yet.
 * @param {Function} props.onChange `( filter ) => void`.
 * @return {JSX.Element} Pills.
 */
export default function SourceFilter( { value, count, pending, onChange } ) {
	const { lockProps, note } = useProLock( FEATURE.ALBUM_PAGE_GALLERIES );
	const labels = {
		all: __( 'All', 'easy-lightbox-wp' ),
		saved: _x( 'Saved', 'Add Galleries filter: saved galleries', 'easy-lightbox-wp' ),
	};

	return (
		<>
			<div className="sp-shaped-album-filter" role="group" aria-label={ __( 'Show', 'easy-lightbox-wp' ) }>
				{ FILTERS.map( ( filter ) => (
					<button
						key={ filter }
						type="button"
						className={ value === filter ? 'is-on' : '' }
						aria-pressed={ value === filter }
						onClick={ () => onChange( filter ) }
					>
						{ labels[ filter ] }{ ' ' }
						{ pending ? (
							<em className="sp-shaped-album-skel is-count" aria-hidden="true" />
						) : (
							<em>{ count }</em>
						) }
					</button>
				) ) }
				<button { ...lockProps() } className="sp-shaped-gallery-pro-lock sp-shaped-album-filter__lock">
					{ __( 'On Pages', 'easy-lightbox-wp' ) }
					{ /* PRO, not rolling to Upgrade: a pill this small reads as
					   jitter, and the card says Upgrade on the same hover. */ }
					<ProPill rolls={ false } />
				</button>
			</div>
			{ note }
		</>
	);
}
