/**
 * ProToggle — a Pro switch, drawn as one more row of the switches around it.
 *
 * Label on the left with the PRO pill straight after it, a switch, off, at the
 * right edge, all in the kit's disabled grey: the panel reads as switches of which
 * one is Pro, not as switches and a callout. The whole row is the lock
 * (`ProLock`), so the card peeks on pointer rest or keyboard focus and pins on a
 * click, and the row writes nothing — there is no setter for it to call.
 *
 * Its pill keeps reading PRO (`rolls={ false }`): the card already opens on the
 * same hover, often on a moving picture of the feature (`preview`), and a pill
 * rolling to "Upgrade" beside a switch was one motion too many.
 *
 * Album Settings' Stacked Covers and the Image Filter & Search panel's Category
 * Filter and Live Image Search are this row.
 *
 * @param {Object} props
 * @param {string} props.feature   Capability-map feature id.
 * @param {string} props.label     The switch's label, as Pro names it.
 * @param {?Node}  [props.preview] Drawn at the top of the card.
 * @return {JSX.Element} Locked switch.
 */
import ProLock from './ProLock';
import './editor.scss';

export default function ProToggle( { feature, label, preview = null } ) {
	return (
		<div className="sp-shaped-gallery-pro-toggle">
			<ProLock feature={ feature } preview={ preview } rolls={ false } className="sp-shaped-gallery-pro-toggle__row">
				<span className="sp-shaped-gallery-pro-toggle__label">{ label }</span>
				<span className="sp-shaped-gallery-pro-toggle__switch" aria-hidden="true" />
			</ProLock>
		</div>
	);
}
