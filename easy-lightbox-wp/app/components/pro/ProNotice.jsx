/**
 * ProNotice — the inspector / drawer upsell, in WP Carousel Free's two shapes:
 *
 *  - `features[]` — a card: title, optional subtitle, a plain bulleted list of
 *    option names (the dot is CSS, so the list adds no icon noise) and a text-only "Upgrade to Pro" link. The whole body of a locked panel
 *    (`ProPanel`), or the closing note of a working inspector panel listing what
 *    that panel gains in Pro. The link is deliberately bare text — no crown, fill
 *    or border — so the note informs without competing with the panel's own
 *    controls for attention.
 *  - `upsell`    — a locked control's note (§26): "<Feature> is a Pro feature",
 *    one sentence, then "Upgrade to Pro". The copy and the URL come from the
 *    capability map (`features.js` → `upsell()`), so a lock passes the feature's
 *    answer through and spells nothing out itself. It is the card `ProLock` floats
 *    beside a locked control. One action, not two: a second link beside it only
 *    split the click, and both went to the same pricing page. A lock may pass a
 *    `preview` drawn above the title, hidden from assistive tech.
 *  - otherwise   — one closing line at the foot of a working panel: `message`
 *    followed by an "Upgrade to Pro!" link.
 *
 * A card's bullet can carry a picture of the option at work: pass it as
 * `{ label, preview }` instead of a string. The bullet stays a bullet — the option
 * is listed, not drawn as a control — and only its label gains a quiet dotted
 * underline, the cue that pointing at it shows something. Pointer rest, keyboard
 * focus or a tap opens the picture in a small card beside the list (`usePeek`, the
 * behaviour the locks' cards use), placed to the left so it covers the canvas, not
 * the list's next bullets. The picture is decoration, hidden from assistive tech:
 * the label already names the option, and a screen reader hears the bullet as
 * before.
 *
 * `message` is always a whole sentence and the link text a second one, so the two
 * are never glued into one translatable fragment (§15).
 *
 * `showOffer` adds the current Pro offer to the card's link as a small "Up to N%
 * off" pill — the one piece of chrome the link carries, because it is information
 * (a price) rather than decoration. It sits INSIDE the link, so the line is one
 * click target and the offer is part of the link's accessible name. The block
 * inspector opts in; the dashboard's Lightbox drawer does not — on the dashboard
 * the offer is the bar above the header (`admin/components/OfferBar.jsx`), and a
 * drawer note repeating it would name the same discount twice on one screen. The
 * number and the moment the offer ends
 * come from the payload only (`useCurrentOffer()`); the pill leaves at that moment,
 * from an already-open card too, and there is no pill without a link to follow.
 *
 * Reads no attributes and writes nothing; every link opens in a new tab and says
 * so to assistive tech.
 */
import { __, sprintf } from '@wordpress/i18n';
import { Popover, VisuallyHidden } from '@wordpress/components';
import { noticeUrl } from './upgrade';
import useCurrentOffer from './useCurrentOffer';
import usePeek from './usePeek';
import './editor.scss';

/**
 * The upgrade link, or its bare text when no URL was published.
 *
 * Its own payload key (`noticeUrl`), not the teasers' `upgradeUrl`: a click on an
 * inspector panel's note is counted apart from one on a locked card, and the
 * dashboard payload re-tags the same key for the Lightbox panel's note.
 *
 * An album lock's note passes its own `url` (`albumUpgradeUrl`), its own campaign
 * tag.
 *
 * @param {Object} props
 * @param {string} props.className Class.
 * @param {Node}   [props.badge]   Rendered after the text, inside the link only.
 * @param {string} [props.url]     Target; the inspector note's own by default.
 * @param {Node}   props.children  Link text.
 * @return {JSX.Element} Link.
 */
function UpgradeLink( { className, badge = null, url = noticeUrl(), children } ) {

	if ( ! url ) {
		return <span className={ className }>{ children }</span>;
	}

	return (
		<a className={ className } href={ url } target="_blank" rel="noopener noreferrer">
			{ children }
			{ badge }
			<VisuallyHidden as="span">
				{ ' ' }
				{ __( '(opens in a new tab)', 'easy-lightbox-wp' ) }
			</VisuallyHidden>
		</a>
	);
}

/**
 * The offer pill, or null when there is no offer to name.
 *
 * Re-renders itself at the moment the offer ends (`useCurrentOffer()`), so an
 * editor left open across the cutoff drops the pill on time instead of at the
 * next reload.
 *
 * @return {(JSX.Element|null)} Pill.
 */
function OfferBadge() {
	const { percent } = useCurrentOffer();

	if ( ! percent ) {
		return null;
	}

	// The leading space keeps "Pro" and "Up" apart in the link's accessible name; as
	// a whitespace-only run between flex items it takes no room on screen.
	return (
		<>
			{ ' ' }
			<span className="sp-shaped-gallery-pro-notice__offer">
				{ sprintf(
					/* translators: %d: discount percentage for new customers, e.g. 75. */
					__( 'Up to %d%% off', 'easy-lightbox-wp' ),
					percent
				) }
			</span>
		</>
	);
}

/**
 * The card's bullets. A bullet with a `preview` opens it beside the list; the
 * others are plain text.
 *
 * One `usePeek()` for the whole list, so moving the pointer down it swaps one
 * picture for the next at once, the way a tooltip group does. A pinned picture
 * closes once its label loses focus (`blurCloses`): the card holds nothing to
 * focus, so there is no dialog to move into.
 *
 * @param {Object}                                      props
 * @param {Array<(string|{label:string,preview:Node})>} props.features Bullets.
 * @return {JSX.Element} List, and the open picture.
 */
function FeatureList( { features } ) {
	const { open, triggerProps, cardProps, close } = usePeek( { blurCloses: true } );
	const items = features.map( ( feature ) => ( 'string' === typeof feature ? { label: feature } : feature ) );
	const shown = open && items.find( ( item ) => item.label === open.key && item.preview );

	return (
		<>
			<ul className="sp-shaped-gallery-pro-notice__list">
				{ items.map( ( { label, preview } ) => (
					<li key={ label }>
						{ preview ? (
							<button
								type="button"
								className="sp-shaped-gallery-pro-notice__peek"
								data-open={ open?.key === label ? '' : undefined }
								{ ...triggerProps( label ) }
							>
								{ label }
							</button>
						) : (
							label
						) }
					</li>
				) ) }
			</ul>
			{ shown && open.anchor?.isConnected && (
				<Popover
					anchor={ open.anchor }
					placement="left-start"
					offset={ 16 }
					shift
					animate={ ! open.pinned }
					focusOnMount={ false }
					onClose={ close }
					className="sp-shaped-gallery-pro-peek__popover"
				>
					<div className="sp-shaped-gallery-pro-peek__card" aria-hidden="true" { ...cardProps }>
						{ shown.preview }
					</div>
				</Popover>
			) }
		</>
	);
}

/**
 * @param {Object}  props
 * @param {string}  [props.title]     Card title.
 * @param {string}  [props.subtitle]  Card lead-in.
 * @param {string}  [props.message]   Closing-line sentence.
 * @param {Array}   [props.features]  Card bullets — a label, or `{ label, preview }`;
 *                                    selects the card shape.
 * @param {string}  [props.linkText]  Link / button text.
 * @param {boolean} [props.showOffer] Name the current Pro offer in the card's link.
 * @param {string}  [props.className] Extra classes.
 * @param {?Object} [props.upsell]    A lock's note (`upsell()`); selects that shape.
 * @param {?Node}   [props.preview]   A lock's picture, above its note's title.
 * @return {JSX.Element} Notice.
 */
export default function ProNotice( {
	title = __( 'Unlock Pro Features!', 'easy-lightbox-wp' ),
	subtitle = '',
	message = '',
	features = [],
	linkText,
	showOffer = false,
	className = '',
	upsell = null,
	preview = null,
} ) {
	const root = `sp-shaped-gallery-pro-notice${ className ? ` ${ className }` : '' }`;

	if ( upsell ) {
		// No role of its own: `ProLock` floats it in a popover, which is a dialog
		// once pinned, and wires the sentence to the control as its description.
		return (
			<div className={ `${ root } is-upsell${ preview ? ' has-preview' : '' }` }>
				{ preview && (
					<div className="sp-shaped-gallery-pro-notice__preview" aria-hidden="true">
						{ preview }
					</div>
				) }
				<p className="sp-shaped-gallery-pro-notice__title">{ upsell.title }</p>
				<p className="sp-shaped-gallery-pro-notice__subtitle">{ upsell.description }</p>
				<div className="sp-shaped-gallery-pro-notice__actions">
					<UpgradeLink className="sp-shaped-gallery-pro-notice__upgrade" url={ upsell.upgradeUrl }>
						{ upsell.upgradeLabel }
					</UpgradeLink>
				</div>
			</div>
		);
	}

	if ( features.length ) {
		return (
			<div className={ `${ root } is-card` }>
				<p className="sp-shaped-gallery-pro-notice__title">{ title }</p>
				{ !! subtitle && <p className="sp-shaped-gallery-pro-notice__subtitle">{ subtitle }</p> }
				<FeatureList features={ features } />
				<UpgradeLink
					className="sp-shaped-gallery-pro-notice__button"
					badge={ showOffer ? <OfferBadge /> : null }
				>
					<span className="sp-shaped-gallery-pro-notice__button-text">
						{ linkText || __( 'Upgrade to Pro', 'easy-lightbox-wp' ) }
					</span>
				</UpgradeLink>
			</div>
		);
	}

	return (
		<p className={ `${ root } is-inline` }>
			{ message }{ ' ' }
			<UpgradeLink className="sp-shaped-gallery-pro-notice__link">
				{ linkText || __( 'Upgrade to Pro!', 'easy-lightbox-wp' ) }
			</UpgradeLink>
		</p>
	);
}
