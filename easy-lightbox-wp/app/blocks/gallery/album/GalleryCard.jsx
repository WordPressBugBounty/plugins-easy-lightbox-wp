/**
 * One gallery card in Add Galleries: its cover (flat, `GalleryStack`), its name, a line
 * under it, and the tick — the same for a reusable gallery, one built on a page and
 * one made in the window.
 */
import { Icon, check } from '@wordpress/icons';
import { CountText, GalleryStack } from './DetailsPanel';

/**
 * @param {Object}   props
 * @param {string}   props.url         Cover URL.
 * @param {number}   props.count       Photos.
 * @param {string}   props.title       Name.
 * @param {Node}     props.meta        The line under the name.
 * @param {Node}     [props.notes]     Lines under that (where it comes from).
 * @param {boolean}  [props.picked]    Ticked.
 * @param {boolean}  [props.inAlbum]   Already in the album: shown ticked, not a toggle.
 * @param {boolean}  [props.active]    Shown in Gallery Details.
 * @param {boolean}  [props.flash]     Just made.
 * @param {string}   [props.badge]     A status badge ("Draft").
 * @param {string}   [props.ariaLabel] Label, when the card is not a toggle.
 * @param {boolean}  [props.toggle]    Whether the card ticks and un-ticks.
 * @param {Function} props.onClick     Click.
 * @return {JSX.Element} Card.
 */
export default function GalleryCard( {
	url,
	count,
	title,
	meta,
	notes = null,
	picked = false,
	inAlbum = false,
	active = false,
	flash = false,
	badge = '',
	ariaLabel,
	toggle = true,
	onClick,
} ) {
	return (
		<button
			type="button"
			className={ [
				'sp-shaped-album-card',
				picked ? 'is-picked' : '',
				inAlbum ? 'is-in' : '',
				active ? 'is-active' : '',
				flash ? 'is-flash' : '',
			].filter( Boolean ).join( ' ' ) }
			aria-pressed={ toggle && ! inAlbum ? picked : undefined }
			aria-label={ ariaLabel }
			onClick={ onClick }
		>
			<GalleryStack url={ url } count={ count } />
			<span className="sp-shaped-album-card__b">
				<span className="sp-shaped-album-card__t">{ title }</span>
				<span className="sp-shaped-album-card__m">
					{ meta }
					<CountText count={ count } />
				</span>
				{ notes }
			</span>
			<span className="sp-shaped-album-card__chk" aria-hidden="true">
				{ ( picked || inAlbum ) && <Icon icon={ check } size={ 16 } /> }
			</span>
			{ badge && <span className="sp-shaped-album-card__badge">{ badge }</span> }
		</button>
	);
}
