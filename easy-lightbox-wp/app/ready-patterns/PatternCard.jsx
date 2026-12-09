/**
 * Ready Patterns — one card: a framed preview (the live library's card, a 4:3
 * image box inside a 20px frame) with a hover Preview overlay, then, outside the
 * frame, a single footer row of title + favourite + Insert.
 *
 * The footer is deliberately ONE row (the reference's), not a title-plus-subtitle
 * stack: the row is vertically centred against a 32px button, so a second line
 * under the title would push every card in the grid taller than its thumbnail
 * frame implies. The pattern's layout is already the sidebar's primary facet, so
 * nothing is lost by not restating it on each card.
 *
 * A premium pattern carries no PRO pill on its thumbnail: the locked CTA in the
 * footer already says "Get Pro", and two marks for the one fact read as clutter
 * rather than emphasis.
 *
 * An Album Demo is drawn by the same card. Its action is **Use style** or
 * **Insert** (`insertLabel`), and a demo with no album to take a style from
 * (`insertable: false`) offers "View demo" (the preview) instead. A demo its
 * author marked Pro is locked like a premium pattern — "Get Pro" in the action's
 * place — and so is one this build cannot insert at all, such as a password album
 * (`PatternLibrary::refuses()`). One marked free is offered even when it uses Pro
 * options: this build draws those its own way. No heart: favourites are a pattern-import shortcut. Its
 * optional badge (New / Hot / Upcoming) is the serving site's own, set per demo.
 *
 * A demo's thumbnail is drawn as an album cover is with Stacked covers on: two
 * turned sheets behind the image (`__card-sheets`), at the front end's deck
 * angles, the whole deck filling the same 4:3 box a pattern's image fills. It is
 * what tells the two tabs' cards apart at a glance — a demo opens a SET of
 * galleries.
 */
import { __ } from '@wordpress/i18n';
import { memo } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { DownloadIcon, HeartIcon, HeartIconFull } from './icons';
import LockedCta from './LockedCta';

/**
 * Label for an Album Demo badge slug. The slugs are hardened to this set on the
 * server (`PatternLibrary::SHOWCASE_TAGS`).
 *
 * @param {string} tag Badge slug.
 * @return {string} Translated label, '' for none.
 */
export function tagLabel( tag ) {
	if ( 'new' === tag ) {
		return __( 'New', 'easy-lightbox-wp' );
	}
	if ( 'hot' === tag ) {
		return __( 'Hot', 'easy-lightbox-wp' );
	}
	if ( 'upcoming' === tag ) {
		return __( 'Upcoming', 'easy-lightbox-wp' );
	}
	return '';
}

/**
 * @param {Object}   props
 * @param {Object}   props.pattern            Manifest row, or an Album Demo row.
 * @param {Function} [props.onInsert]         Insert handler, receives the pattern.
 *                                            Ignored for a row with `insertable: false`.
 * @param {Function} props.onPreview          Preview handler, receives the pattern.
 * @param {boolean}  props.isInserting        Whether THIS pattern is importing.
 * @param {boolean}  props.isBlocked          Whether another import is in flight.
 * @param {boolean}  props.isFavorite         Whether it is favourited.
 * @param {Function} [props.onToggleFavorite] Favourite handler; absent hides the heart.
 * @param {boolean}  [props.isStacked]        Draw the thumbnail as a stacked album cover.
 * @param {string}   [props.insertLabel]      The insert button's text; "Insert" by default.
 * @param {boolean}  props.isLocked           Whether this build may insert it.
 * @return {JSX.Element} Card.
 */
function PatternCard( {
	pattern,
	onInsert,
	onPreview,
	isInserting,
	isBlocked,
	isFavorite,
	onToggleFavorite,
	isLocked,
	isStacked = false,
	insertLabel,
} ) {
	const name = decodeEntities( pattern.name || '' );
	const canInsert = !! onInsert && false !== pattern.insertable;
	const label = insertLabel || __( 'Insert', 'easy-lightbox-wp' );
	const tag = tagLabel( pattern.tag );

	return (
		<article className="sp-shaped-patterns__card" role="listitem">
			<div className={ `sp-shaped-patterns__card-thumb${ isStacked ? ' is-stacked' : '' }` }>
				<div className="sp-shaped-patterns__card-media">
					{ isStacked && <span className="sp-shaped-patterns__card-sheets" aria-hidden="true" /> }

					{ pattern.image ? (
						<img src={ pattern.image } alt={ name } loading="lazy" decoding="async" />
					) : (
						<span className="sp-shaped-patterns__card-thumb-placeholder" />
					) }

					{ !! tag && (
						<span className={ `sp-shaped-patterns__card-tag is-${ pattern.tag }` }>
							{ tag }
						</span>
					) }

					{ /* The overlay is a real button so it is reachable by keyboard; the
					     hover treatment is presentation only. */ }
					<button
						type="button"
						className="sp-shaped-patterns__preview-link"
						onClick={ () => onPreview( pattern ) }
					>
						<span className="dashicons dashicons-visibility" />
						{ __( 'Preview', 'easy-lightbox-wp' ) }
					</button>
				</div>
			</div>

			<div className="sp-shaped-patterns__card-body">
				<h3 className="sp-shaped-patterns__card-title" title={ name }>
					{ name }
				</h3>

				{ onToggleFavorite && (
					<button
						type="button"
						className={ `sp-shaped-patterns__favorite-btn${
							isFavorite ? ' is-favorite' : ''
						}` }
						aria-pressed={ isFavorite }
						aria-label={
							isFavorite
								? `${ __( 'Remove from favourites', 'easy-lightbox-wp' ) }: ${ name }`
								: `${ __( 'Add to favourites', 'easy-lightbox-wp' ) }: ${ name }`
						}
						onClick={ () => onToggleFavorite( pattern.ID ) }
					>
						{ isFavorite ? <HeartIconFull /> : <HeartIcon /> }
					</button>
				) }

				{ isLocked && <LockedCta label={ __( 'Get Pro', 'easy-lightbox-wp' ) } /> }

				{ ! isLocked && canInsert && (
					<button
						type="button"
						className={ `sp-shaped-patterns__insert-btn${ isInserting ? ' is-busy' : '' }` }
						aria-label={ insertLabel ? `${ insertLabel }: ${ name }` : undefined }
						onClick={ () => onInsert( pattern ) }
						disabled={ isInserting || isBlocked }
					>
						{ isInserting ? __( 'Inserting…', 'easy-lightbox-wp' ) : label }
						{ isInserting ? (
							<span className="dashicons dashicons-update sp-shaped-patterns__spin" />
						) : (
							<DownloadIcon />
						) }
					</button>
				) }

				{ ! isLocked && ! canInsert && (
					<button
						type="button"
						className="sp-shaped-patterns__insert-btn"
						aria-label={ `${ __( 'View demo', 'easy-lightbox-wp' ) }: ${ name }` }
						onClick={ () => onPreview( pattern ) }
					>
						{ __( 'View demo', 'easy-lightbox-wp' ) }
						<span className="dashicons dashicons-visibility" />
					</button>
				) }
			</div>
		</article>
	);
}

export default memo( PatternCard );
