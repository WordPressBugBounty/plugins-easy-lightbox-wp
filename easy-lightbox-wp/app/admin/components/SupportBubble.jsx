/**
 * SupportBubble — the floating support affordance in the corner of the dashboard.
 *
 * It is the plugin's own button, drawn from a bundled icon, so opening a dashboard
 * screen requests nothing from a third party. With a Crisp website id configured, a
 * click loads Crisp and opens its chat window ({@link startCrisp}). With no id — chat
 * switched off via an empty `SHAPED_GALLERY_CRISP_WEBSITE_ID` — it is a link to the
 * support page instead, so the affordance exists either way.
 *
 * Loading Crisp takes a moment, and a corner that empties on click reads as a button
 * that broke. So the button stays where it is, busy (a spinner, `aria-busy`, a name
 * saying what it is doing), and gives way only when Crisp reports its chat is on
 * screen — Crisp then draws its own launcher, and two bubbles would be worse than one.
 * A script that never arrives (an ad-blocker, a network refusing crisp.chat) or never
 * comes up (`STALL_MS`) turns the button into the support link, so a click always ends
 * somewhere; if Crisp does come up after all, it still takes the corner.
 *
 * The Live Chat Support switch (Advanced Controls) overrides all of this: off means
 * nothing in the corner — no button, no link, and a chat already opened on this page
 * hidden. The switch's value starts from the page-load config and then follows every
 * confirmed save, so turning it off hides the chat at once rather than after a reload.
 */
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { ChatBubbleIcon } from '@shaped-gallery/icons';
import { useConfig } from '../ConfigContext';
import { setCrispVisible, startCrisp } from '../live-chat';
import { subscribeSaved } from '../pages/Settings/useSettings';

/**
 * How long a click waits for Crisp's chat before offering the support link instead.
 *
 * Long enough for Crisp's script and session on a slow connection; past it, the likely
 * cause is a site id Crisp does not know, which loads the script and then draws nothing.
 *
 * @type {number}
 */
export const STALL_MS = 15000;

/**
 * @return {(JSX.Element|null)} Support button or link, or null when Crisp owns the corner or chat is off.
 */
export default function SupportBubble() {
	const { liveChat } = useConfig();
	const websiteId = liveChat?.websiteId || '';
	const [ enabled, setEnabled ] = useState( false !== liveChat?.enabled );
	// idle → loading → ready (Crisp owns the corner) | failed (the support link).
	// Crisp already on the page (loaded before this mount) owns the corner from the start.
	const [ status, setStatus ] = useState( () => ( window.$crisp ? 'ready' : 'idle' ) );
	const buttonRef = useRef( null );
	const linkRef = useRef( null );
	const focusLink = useRef( false );

	useEffect(
		() =>
			subscribeSaved( ( saved ) => {
				if ( 'liveChatSupport' in saved ) {
					setEnabled( !! saved.liveChatSupport );
				}
			} ),
		[]
	);

	useEffect( () => {
		setCrispVisible( enabled );
	}, [ enabled ] );

	useEffect( () => {
		if ( 'loading' !== status ) {
			return undefined;
		}
		const timer = window.setTimeout( () => giveUp(), STALL_MS );
		return () => window.clearTimeout( timer );
	}, [ status ] );

	// The button the reader was on has just become the link: keep them on it.
	useEffect( () => {
		if ( 'failed' === status && focusLink.current ) {
			focusLink.current = false;
			linkRef.current?.focus();
		}
	}, [ status ] );

	/**
	 * Swap the busy button for the support link. Crisp coming up later still wins.
	 *
	 * @return {void}
	 */
	function giveUp() {
		focusLink.current = buttonRef.current === buttonRef.current?.ownerDocument.activeElement;
		setStatus( ( current ) => ( 'ready' === current ? current : 'failed' ) );
	}

	/**
	 * Load Crisp and wait for its chat. A second click while loading does nothing.
	 *
	 * @return {void}
	 */
	function start() {
		if ( 'idle' !== status ) {
			return;
		}
		const loading = startCrisp( websiteId, {
			onReady: () => setStatus( 'ready' ),
			onError: giveUp,
		} );
		if ( loading ) {
			setStatus( ( current ) => ( 'idle' === current ? 'loading' : current ) );
		}
	}

	if ( ! enabled || 'ready' === status ) {
		return null;
	}

	if ( websiteId && 'failed' !== status ) {
		const loading = 'loading' === status;

		return (
			<button
				ref={ buttonRef }
				type="button"
				className={ `sp-shaped-gallery-dash-support${ loading ? ' is-loading' : '' }` }
				title={ liveChat?.label }
				aria-busy={ loading ? 'true' : undefined }
				onClick={ start }
			>
				{ loading ? (
					<span className="sp-shaped-gallery-dash-support__spinner" aria-hidden="true" />
				) : (
					<span aria-hidden="true">
						<ChatBubbleIcon />
					</span>
				) }
				<span className="sp-shaped-gallery-dash-sr">
					{ loading ? __( 'Opening the support chat…', 'easy-lightbox-wp' ) : liveChat?.openLabel }
				</span>
			</button>
		);
	}

	if ( ! liveChat?.fallbackUrl ) {
		return null;
	}

	return (
		<a
			ref={ linkRef }
			className="sp-shaped-gallery-dash-support"
			href={ liveChat.fallbackUrl }
			target="_blank"
			rel="noreferrer"
			title={ liveChat?.label }
		>
			<span aria-hidden="true">
				<ChatBubbleIcon />
			</span>
			<span className="sp-shaped-gallery-dash-sr">{ liveChat?.openLabel }</span>
		</a>
	);
}
