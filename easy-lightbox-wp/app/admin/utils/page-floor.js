/**
 * Keep the dashboard's footer on the page's bottom edge.
 *
 * The dashboard is at least a viewport tall, so on a short route its footer sits at
 * the bottom of the window. But the admin side menu can be taller than the window,
 * and then it makes the page longer than the dashboard: scrolled down, the footer
 * floats mid-page with bare ground under it. No CSS can stretch the dashboard to
 * the menu's height — core floats the menu beside it — so the menu is measured, and
 * the dashboard is told how far down it reaches (`--sp-shaped-gallery-dash-floor`,
 * read by its `min-height` in admin.scss).
 */
import { useEffect } from '@wordpress/element';

/**
 * Custom property the dashboard's `min-height` reads.
 *
 * @type {string}
 */
export const FLOOR_PROPERTY = '--sp-shaped-gallery-dash-floor';

/**
 * How tall the dashboard must be to end where the side menu ends.
 *
 * Both edges are viewport-relative, so the answer does not change with scroll. A
 * menu that is hidden (the small-screen admin, where it opens as an overlay) has a
 * zero box and asks for nothing.
 *
 * @param {number} menuBottom Bottom edge of the side menu.
 * @param {number} top        Top edge of the dashboard.
 * @return {number} Minimum height in whole pixels, 0 when the menu asks for none.
 */
export function pageFloor( menuBottom, top ) {
	if ( ! Number.isFinite( menuBottom ) || ! Number.isFinite( top ) || menuBottom <= 0 ) {
		return 0;
	}
	return Math.max( 0, Math.ceil( menuBottom - top ) );
}

/**
 * Hold the dashboard's floor at the side menu's bottom edge.
 *
 * Re-measured when the menu changes size (folded, a submenu opened), when the
 * window does, and when the content above the dashboard does (a notice removed).
 *
 * @param {{current: (HTMLElement|null)}} rootRef The dashboard's root node.
 * @return {void}
 */
export function usePageFloor( rootRef ) {
	useEffect( () => {
		const root = rootRef.current;
		const doc = root?.ownerDocument;
		const menu = doc?.getElementById( 'adminmenuwrap' );
		if ( ! root || ! menu ) {
			return undefined;
		}

		const measure = () => {
			const floor = pageFloor(
				menu.getBoundingClientRect().bottom,
				root.getBoundingClientRect().top
			);
			root.style.setProperty( FLOOR_PROPERTY, `${ floor }px` );
		};

		measure();

		const view = doc.defaultView;
		view.addEventListener( 'resize', measure );

		let observer = null;
		if ( 'function' === typeof view.ResizeObserver ) {
			observer = new view.ResizeObserver( measure );
			observer.observe( menu );
			const above = doc.getElementById( 'wpbody-content' );
			if ( above ) {
				observer.observe( above );
			}
		}

		return () => {
			view.removeEventListener( 'resize', measure );
			observer?.disconnect();
		};
	}, [ rootRef ] );
}
