/**
 * ResetButton — icon button that restores a control to its default value.
 * Rendered by the responsive controls (RangeControl, ComponentTopSection) only
 * when the current value differs from the default.
 *
 * @param {Object}   props
 * @param {Function} props.onClick Reset handler.
 * @param {string}   [props.label] Accessible label.
 * @return {JSX.Element} Button.
 */
import { Button } from '@wordpress/components';
import { useLayoutEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ResetIcon } from '@shaped-gallery/icons';
import { moveFocusFromReset } from '@shaped-gallery/lib/reset-focus';
import '../shared.scss';

export default function ResetButton( { onClick, label = __( 'Reset to default', 'easy-lightbox-wp' ) } ) {
	const buttonRef = useRef( null );

	/*
	 * The button is rendered only while the value differs from the default, so the
	 * reset it performs is also what unmounts it. A layout-effect cleanup is the one
	 * moment the node is still in the DOM and still focused, so focus is handed to
	 * the control's input there, before the removal. See app/lib/reset-focus.js.
	 */
	useLayoutEffect( () => () => moveFocusFromReset( buttonRef.current ), [] );

	return (
		<Button ref={ buttonRef } className="sp-shaped-gallery-reset" label={ label } showTooltip onClick={ onClick }>
			<ResetIcon />
		</Button>
	);
}
