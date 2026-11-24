/**
 * SupportBubble — the floating support affordance in the corner of the dashboard.
 *
 * With a Crisp website id configured, Crisp is loaded and draws its own launcher,
 * so this component renders nothing (two bubbles would be worse than one). With no
 * id — chat switched off via an empty `SHAPED_GALLERY_CRISP_WEBSITE_ID` — it falls
 * back to a link to the support page, so the affordance exists either way.
 *
 * The Live Chat Support switch (Advanced Controls) overrides both: off means nothing
 * in the corner — no Crisp and no fallback link. The switch's value starts from the
 * page-load config and then follows every confirmed save, so turning it off hides the
 * chat at once rather than after a reload.
 */
import { useEffect, useState } from '@wordpress/element';
import { ChatBubbleIcon } from '@shaped-gallery/icons';
import { useConfig } from '../ConfigContext';
import { setCrispVisible } from '../live-chat';
import { subscribeSaved } from '../pages/Settings/useSettings';

/**
 * @return {(JSX.Element|null)} Fallback bubble, or null when Crisp owns it or chat is off.
 */
export default function SupportBubble() {
	const { liveChat } = useConfig();
	const websiteId = liveChat?.websiteId || '';
	const [ enabled, setEnabled ] = useState( false !== liveChat?.enabled );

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
		setCrispVisible( websiteId, enabled );
	}, [ websiteId, enabled ] );

	if ( ! enabled || websiteId ) {
		return null;
	}

	if ( ! liveChat?.fallbackUrl ) {
		return null;
	}

	return (
		<a
			className="sp-shaped-gallery-dash-support"
			href={ liveChat.fallbackUrl }
			target="_blank"
			rel="noreferrer"
			title={ liveChat.label }
		>
			<span aria-hidden="true">
				<ChatBubbleIcon />
			</span>
			<span className="sp-shaped-gallery-dash-sr">{ liveChat.openLabel }</span>
		</a>
	);
}
