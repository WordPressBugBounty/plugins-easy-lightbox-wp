/**
 * Responsive — inline device switcher (Desktop / Tablet / Mobile) rendered
 * beside responsive controls. Reads the active device from the shared
 * `useDeviceType` hook (lowercase) and dispatches the editor's preview device
 * type back (capitalized, as WordPress stores it), so per-device editing works
 * from within any control header without a separate toolbar.
 *
 * The devices open as a column under the icon, or above it when the control
 * sits too near the bottom of the sidebar for the column to fit below. The icon
 * is a button ({@see useMenuToggle}): hover opens the column as before, and so do
 * click and Enter, for a keyboard that `:hover` alone left with no way in.
 */
import { dispatch } from '@wordpress/data';
import { useRef, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useDeviceType } from '@shaped-gallery/hooks';
import { DesktopIcon, TabletIcon, MobileIcon } from '@shaped-gallery/icons';
import useMenuToggle from '../menuToggle';
import '../shared.scss';

/** Device rows: [ lowercase key (host), WP-stored value, glyph, label ]. */
const DEVICES = [
	{ key: 'desktop', wp: 'Desktop', Icon: DesktopIcon, label: __( 'Desktop', 'easy-lightbox-wp' ) },
	{ key: 'tablet', wp: 'Tablet', Icon: TabletIcon, label: __( 'Tablet', 'easy-lightbox-wp' ) },
	{ key: 'mobile', wp: 'Mobile', Icon: MobileIcon, label: __( 'Mobile', 'easy-lightbox-wp' ) },
];

/**
 * Set the canvas's preview device — the one writer; `editorDeviceType()` in
 * `@shaped-gallery/hooks` is the one reader.
 *
 * `core/editor` owns the device in the post AND site editors since WP 6.5 (this
 * plugin needs 6.8), so there is no store to pick by sniffing the canvas any more.
 * The experimental preview-device actions on `core/edit-post` and
 * `core/edit-site` it replaced are deprecated aliases of it that log on every
 * call. Optional-chained: a page builder or the widgets screen can mount the block
 * with no `core/editor` store, where there is no device to set.
 *
 * @param {string} wpDevice Capitalized device value ('Desktop'|'Tablet'|'Mobile').
 */
function setPreviewDevice( wpDevice ) {
	dispatch( 'core/editor' )?.setDeviceType?.( wpDevice );
}

/** The gap between the icon and the menu, in px (`margin` in shared.scss). */
const MENU_GAP = 2;

/**
 * Room above and below an element inside whatever clips it: the nearest
 * ancestor that scrolls or hides overflow (the block sidebar), else the window.
 *
 * @param {HTMLElement} el Element.
 * @return {{above: number, below: number}} Free px on each side.
 */
export function roomAround( el ) {
	const box = el.getBoundingClientRect();
	let top = 0;
	let bottom = window.innerHeight;
	for ( let node = el.parentElement; node && node !== document.body; node = node.parentElement ) {
		if ( /(auto|scroll|hidden)/.test( window.getComputedStyle( node ).overflowY ) ) {
			const clip = node.getBoundingClientRect();
			top = Math.max( top, clip.top );
			bottom = Math.min( bottom, clip.bottom );
			break;
		}
	}
	return { above: box.top - top, below: bottom - box.bottom };
}

/**
 * Whether the menu should open upward: only when it does not fit below and
 * does fit above. When it fits neither way, below wins, so scrolling the
 * sidebar brings it into view.
 *
 * @param {{above: number, below: number}} room Free px on each side.
 * @param {number}                         need The menu's height plus its gap.
 * @return {boolean} Open upward.
 */
export function opensUp( room, need ) {
	return room.below < need && room.above >= need;
}

/**
 * @return {JSX.Element} Switcher.
 */
export default function Responsive() {
	const device = useDeviceType();
	const active = DEVICES.find( ( d ) => d.key === device ) || DEVICES[ 0 ];
	const Active = active.Icon;
	const ref = useRef();
	const menu = useRef();
	const [ up, setUp ] = useState( false );

	// Measured as the pointer arrives or the button opens it, before the menu
	// fades in: where the control sits changes every time the sidebar scrolls.
	const place = () => {
		if ( ref.current && menu.current ) {
			setUp( opensUp( roomAround( ref.current ), menu.current.offsetHeight + MENU_GAP ) );
		}
	};

	const { open, toggleProps, wrapProps, pick } = useMenuToggle( place );

	return (
		<div
			ref={ ref }
			className={ 'sp-shaped-gallery-responsive' + ( up ? ' is-up' : '' ) + ( open ? ' is-open' : '' ) }
			onMouseEnter={ place }
			{ ...wrapProps }
		>
			<button
				{ ...toggleProps }
				className="sp-shaped-gallery-responsive__current"
				aria-label={ sprintf(
					/* translators: %s: the device the editor previews, e.g. Desktop. */
					__( 'Preview device: %s', 'easy-lightbox-wp' ),
					active.label
				) }
			>
				<Active />
			</button>
			<div ref={ menu } className="sp-shaped-gallery-responsive__menu">
				{ DEVICES.map( ( { key, wp, Icon, label } ) => (
					<Button
						key={ key }
						label={ label }
						showTooltip
						// Beside the column, not under it, where it would cover the next device.
						tooltipPosition="middle left"
						className={ device === key ? 'is-active' : '' }
						onClick={ pick( () => setPreviewDevice( wp ) ) }
					>
						<Icon />
					</Button>
				) ) }
			</div>
		</div>
	);
}
