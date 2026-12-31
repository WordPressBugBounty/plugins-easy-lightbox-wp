/**
 * Units — unit switcher (px / % / em …), opened by hover or by its button
 * ({@see useMenuToggle}), for a control that
 * carries a `unit` on its attribute value. Supports both a scalar `unit` and a
 * per-device `unit: { desktop, tablet, mobile }`, writing back through the
 * `attributesKey` convention.
 *
 * Used by the gap controls (via `SPRangeControl`'s `units`) and the styling
 * controls (Spacing, Border, …).
 *
 * @param {Object}   props
 * @param {Object}   props.attributes     Attribute value carrying `unit`.
 * @param {string}   props.attributesKey  Attribute name to write.
 * @param {Function} props.setAttributes  setAttributes.
 * @param {string[]} [props.units]        Available units.
 * @param {Function} [props.onUnitChange] Custom handler `({ unit, device })` (overrides the write).
 * @return {JSX.Element} Switcher.
 */
import { memo } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useDeviceType } from '@shaped-gallery/hooks';
import useMenuToggle from '../menuToggle';
import '../shared.scss';

function Units( {
	attributes,
	attributesKey,
	setAttributes,
	units = [ 'px', '%', 'em' ],
	onUnitChange,
} ) {
	const device = useDeviceType();
	const current =
		typeof attributes?.unit === 'object' ? attributes.unit[ device ] : attributes?.unit;

	const setUnit = ( next ) => {
		const value = next.toLowerCase();
		if ( onUnitChange ) {
			onUnitChange( { unit: value, device } );
			return;
		}
		const unit =
			typeof attributes.unit === 'object'
				? { ...attributes.unit, [ device ]: value }
				: value;
		setAttributes( { [ attributesKey ]: { ...attributes, unit } } );
	};

	const { open, toggleProps, wrapProps, pick } = useMenuToggle();

	return (
		<div className={ 'sp-shaped-gallery-units' + ( open ? ' is-open' : '' ) } { ...wrapProps }>
			<button
				{ ...toggleProps }
				className="sp-shaped-gallery-units__current"
				aria-label={ sprintf(
					/* translators: %s: the unit a value is in, e.g. px. */
					__( 'Unit: %s', 'easy-lightbox-wp' ),
					current
				) }
			>
				{ current }
			</button>
			<div className="sp-shaped-gallery-units__menu">
				{ units.map( ( u ) => (
					<Button
						key={ u }
						className={ current === u.toLowerCase() ? 'is-active' : '' }
						onClick={ pick( () => setUnit( u ) ) }
					>
						{ u }
					</Button>
				) ) }
			</div>
		</div>
	);
}

export default memo( Units );
