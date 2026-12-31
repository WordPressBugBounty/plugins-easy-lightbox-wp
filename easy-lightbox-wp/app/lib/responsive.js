/**
 * Shared responsive-value resolution — the single source for the gallery's
 * breakpoints and the device/value pickers.
 *
 * Previously this logic was triplicated: shaped-layout.js had its own `deviceKey`
 * and `pickResponsive`, layout-math.js defined `resolveResponsive`, and PHP
 * hard-coded the same breakpoints in its media queries. They must all agree or
 * the editor preview, the frontend runtime and the stylesheet resolve different
 * devices. This module is the JS side of that agreement; `layout-math.js`
 * re-exports `resolveResponsive` from here for back-compat.
 */

/**
 * Max-width breakpoints (px). Mirrors the style.scss media queries and the
 * editor's `useDeviceType` (<=600 mobile, <=1024 tablet, else desktop).
 */
export const BREAKPOINTS = { tablet: 1024, mobile: 600 };

/**
 * Active responsive breakpoint for a viewport width.
 *
 * Without a width it asks the window the stylesheet's own media queries (Pro's
 * fix). It used to read `innerWidth`, which on a phone is the LAYOUT viewport:
 * anything wider than the screen stretches it — a 390px phone reported 663px —
 * while `max-width` media queries still match the device width. The runtime then
 * measured a phone board with the tablet's column count that the stylesheet was
 * not drawing.
 *
 * @param {number} [width] Viewport width in px; defaults to the current window.
 * @return {('desktop'|'tablet'|'mobile')} Device key.
 */
export function deviceKey( width ) {
	if ( undefined === width ) {
		const view = typeof window !== 'undefined' ? window : null;
		if ( view?.matchMedia ) {
			if ( view.matchMedia( `(max-width: ${ BREAKPOINTS.mobile }px)` ).matches ) {
				return 'mobile';
			}
			return view.matchMedia( `(max-width: ${ BREAKPOINTS.tablet }px)` ).matches ? 'tablet' : 'desktop';
		}
		width = view ? view.innerWidth : 0;
	}
	if ( width <= BREAKPOINTS.mobile ) {
		return 'mobile';
	}
	if ( width <= BREAKPOINTS.tablet ) {
		return 'tablet';
	}
	return 'desktop';
}

/**
 * Resolve a responsive value object to a given breakpoint. Scalars pass through.
 *
 * @param {{desktop:*,tablet:*,mobile:*}|*} value  Responsive value or scalar.
 * @param {('desktop'|'tablet'|'mobile')}   device Active device.
 * @return {*} Value for the device (falls back to desktop).
 */
export function resolveResponsive( value, device ) {
	if ( ! value || typeof value !== 'object' ) {
		return value;
	}
	return value[ device ] ?? value.desktop;
}

/**
 * Resolve a responsive numeric bundle to an integer for a device: the device
 * slot, else desktop, else `fallback`.
 *
 * The one numeric resolution both sides of a measured layout use — the frontend
 * runtime through `pickResponsive()` below, the editor previews directly with
 * their active device. "Not a number" is the only reason to fall back, so a 0 is
 * kept: the previews used to write `resolveResponsive( gap ) || 20`, which turned
 * a gap the author set to 0 into 20px in the canvas while the frontend laid the
 * same gallery out with none, and a justified gallery packed different rows on
 * each side (§18). `parseInt`, like the runtime always has, so both truncate a
 * fractional value the same way.
 *
 * @param {{desktop:*,tablet:*,mobile:*}|*} value    Responsive bundle.
 * @param {('desktop'|'tablet'|'mobile')}   device   Active device.
 * @param {number}                          fallback Value when no slot is numeric.
 * @return {number} Resolved integer.
 */
export function resolveResponsiveNumber( value, device, fallback ) {
	const bundle = value && typeof value === 'object' ? value : {};
	const n = parseInt( bundle[ device ], 10 );
	if ( Number.isFinite( n ) ) {
		return n;
	}
	const d = parseInt( bundle.desktop, 10 );
	return Number.isFinite( d ) ? d : fallback;
}

/**
 * Resolve a responsive `data-*` JSON string ({desktop,tablet,mobile}) to a
 * numeric value for the current viewport, falling back to desktop then a scalar
 * default. Used by the frontend runtime to read the container's data-* geometry.
 *
 * @param {string} json     Raw JSON attribute (e.g. box.dataset.cols).
 * @param {number} fallback Value when nothing parses.
 * @return {number} Resolved number.
 */
export function pickResponsive( json, fallback ) {
	let obj = {};
	try {
		obj = JSON.parse( json || '{}' );
	} catch ( e ) {
		// keep empty → falls through to fallback
	}
	return resolveResponsiveNumber( obj, deviceKey(), fallback );
}
