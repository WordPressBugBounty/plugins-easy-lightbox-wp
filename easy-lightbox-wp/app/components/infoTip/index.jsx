/**
 * InfoTip — a small "i" affordance that carries a control's help text in a
 * hover / focus tooltip, instead of printing it under the control. Rendered
 * beside a field's label — in this build, Edit Album's (ShapedGallery Pro's
 * component, §26).
 *
 * A button, because it is the only carrier of the text: it must be focusable so
 * keyboard and screen-reader users reach the same information. Its own label is
 * generic; Tooltip links the text to it via `aria-describedby`.
 *
 * Looks like the dashboard's option-row help (Settings → Lightbox): the icon and
 * the bubble come from the same mixins (styles/_info-tip.scss). The bubble is
 * reached through Tooltip's `className`, so no other tooltip in the editor is
 * restyled; core's bubble does not wrap, so the text sits in a block that carries
 * the 240px cap itself, which also keeps it right where `className` is ignored.
 *
 * @param {Object} props
 * @param {string} props.text Help text shown in the tooltip.
 * @return {JSX.Element|null} Info button, or null when there is no text.
 */
import { Tooltip } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { InfoIcon } from '@shaped-gallery/icons';
import '../shared.scss';

export default function InfoTip( { text } ) {
	if ( ! text ) {
		return null;
	}

	return (
		<Tooltip className="sp-shaped-gallery-info-tip__bubble" text={ <span className="sp-shaped-gallery-info-tip__text">{ text }</span> }>
			<button type="button" className="sp-shaped-gallery-info-tip" aria-label={ __( 'More information', 'easy-lightbox-wp' ) }>
				<InfoIcon />
			</button>
		</Tooltip>
	);
}
