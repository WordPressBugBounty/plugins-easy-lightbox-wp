/**
 * ProSelect — a select whose Pro choices sit in its own list, locked (§26).
 *
 * Where a native `<select>` would have to drop a Pro choice (an `<option>` can hold
 * no pill, take no hover and say nothing about why it is disabled), this draws the
 * field as a menu button with the same face as the kit's selects, and lists the Pro
 * choices last, each a lock from the kit (`useProLock`): a PRO pill beside the
 * label, the map's sentence as its description, and the upgrade card that peeks on
 * pointer rest or keyboard focus and pins on a click. Choosing a free option writes
 * it and closes the list; a lock writes nothing — there is no setter for it to call.
 *
 * One deliberate departure from a plain menu: Escape on a lock whose card is open
 * closes the card and leaves the list open. The list's popover listens for Escape
 * natively, before React sees the key, so the menu claims the key first
 * (`preventDefault()`, which core's dialog handling respects) whenever a card is up.
 *
 * Pattern: a menu button (`aria-haspopup`, `aria-expanded`) over a `role="menu"` of
 * `menuitemradio`s plus the locks as `menuitem`s; arrow keys move through all of
 * them (`NavigableMenu`), so a keyboard user meets the locked choice where a pointer
 * user sees it. The button's name is the field's label and its current value.
 */
import { Dropdown, NavigableMenu } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useRef } from '@wordpress/element';
import { Icon, check, chevronDown } from '@wordpress/icons';
import { ProPill, useProLock } from './ProLock';
import './editor.scss';

/**
 * The open list: the free options, then the locks and their shared card.
 *
 * @param {Object}   props
 * @param {string}   props.label    Field label, the menu's name.
 * @param {string}   props.value    Current value.
 * @param {Array}    props.options  Free options, `{ label, value }[]`.
 * @param {Array}    props.locked   Pro options, `{ label, value }[]`.
 * @param {string}   props.feature  Capability-map feature the locks show.
 * @param {Function} props.onChange `( value ) => void`.
 * @param {Function} props.onClose  Close the list.
 * @param {number}   props.width    The field's width: the list is never narrower.
 * @return {JSX.Element} Menu.
 */
function Menu( { label, value, options, locked, feature, onChange, onClose, width } ) {
	// Beside the list, not under it: the list sits under its field with little room
	// below, and a card that flipped above the lock would cover the other choices.
	const { lockProps, note, openKey } = useProLock( feature, { placement: 'left-start' } );
	const menu = useRef();
	const cardOpen = useRef( false );
	cardOpen.current = null !== openKey;

	useEffect( () => {
		const node = menu.current;
		const claimEscape = ( event ) => {
			if ( 'Escape' === event.key && cardOpen.current ) {
				event.preventDefault();
			}
		};
		node.addEventListener( 'keydown', claimEscape );
		return () => node.removeEventListener( 'keydown', claimEscape );
	}, [] );

	return (
		<>
			<NavigableMenu
				ref={ menu }
				className="sp-shaped-gallery-pro-select__menu"
				aria-label={ label }
				style={ { minWidth: width || undefined } }
				cycle
			>
				{ options.map( ( option ) => (
					<button
						key={ option.value }
						type="button"
						role="menuitemradio"
						aria-checked={ option.value === value }
						className="sp-shaped-gallery-pro-select__option"
						onClick={ () => {
							onChange( option.value );
							onClose();
						} }
					>
						<span className="sp-shaped-gallery-pro-select__text">{ option.label }</span>
						{ option.value === value && <Icon icon={ check } size={ 20 } /> }
					</button>
				) ) }
				{ locked.map( ( option ) => (
					<button
						key={ option.value }
						{ ...lockProps( option.value ) }
						role="menuitem"
						className="sp-shaped-gallery-pro-select__option is-locked"
					>
						<span className="sp-shaped-gallery-pro-select__text">{ option.label }</span>
						<ProPill />
					</button>
				) ) }
			</NavigableMenu>
			{ note }
		</>
	);
}

/**
 * @param {Object}   props
 * @param {string}   props.label       Field label.
 * @param {string}   props.value       Current value; may be a locked one a Pro site stored.
 * @param {Array}    props.options     Free options, `{ label, value }[]`.
 * @param {Array}    props.locked      Pro options, `{ label, value }[]`, listed last.
 * @param {string}   props.feature     Capability-map feature the locks show.
 * @param {Function} props.onChange    `( value ) => void`, for a free option only.
 * @param {string}   [props.className] Extra classes.
 * @return {JSX.Element} Field.
 */
export default function ProSelect( { label, value, options, locked, feature, onChange, className = '' } ) {
	const id = useInstanceId( ProSelect, 'sp-shaped-gallery-pro-select' );
	const field = useRef();
	const current = [ ...options, ...locked ].find( ( option ) => option.value === value ) || options[ 0 ];

	return (
		<div ref={ field } className={ `sp-shaped-gallery-pro-select sp-shaped-gallery-cmp-mb ${ className }`.trim() }>
			<div className="sp-shaped-gallery-control-head">
				<div className="sp-shaped-gallery-control-head__left">
					<span id={ `${ id }-label` } className="sp-shaped-gallery-control__title">
						{ label }
					</span>
				</div>
			</div>
			<Dropdown
				className="sp-shaped-gallery-pro-select__dropdown"
				contentClassName="sp-shaped-gallery-pro-select__popover"
				popoverProps={ { placement: 'bottom-start', offset: 4 } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<button
						type="button"
						className="sp-shaped-gallery-pro-select__toggle"
						aria-haspopup="true"
						aria-expanded={ isOpen }
						aria-labelledby={ `${ id }-label ${ id }-value` }
						onClick={ onToggle }
					>
						<span id={ `${ id }-value` } className="sp-shaped-gallery-pro-select__text">
							{ current.label }
						</span>
						<Icon icon={ chevronDown } size={ 18 } />
					</button>
				) }
				renderContent={ ( { onClose } ) => (
					<Menu
						label={ label }
						value={ value }
						options={ options }
						locked={ locked }
						feature={ feature }
						onChange={ onChange }
						onClose={ onClose }
						width={ field.current?.offsetWidth }
					/>
				) }
			/>
		</div>
	);
}
