/**
 * Editor mirror of the PHP ImageVideoStyle contributor
 * (src/Render/Css/Contributors/ImageVideoStyle.php) — the per-item media styling
 * from the Image & Video Settings panel's Style tab, as `--sp-shaped-gallery-iv-*`
 * custom properties, plus the mirror of the renderer's container modifier classes.
 *
 * The frontend emits the full responsive var set (desktop + `-t`/`-m`) and lets the
 * CSS media queries pick the device. The editor previews ONE device at a time (via
 * useDeviceType), so — exactly like geometryStyle / ajaxStyle — it resolves the one
 * responsive value (margin) for the active device and writes it into the base AND
 * `-t`/`-m` slots, so the shared style.scss media queries (which fire on the narrow
 * editor iframe) can't override the preview. Every other property is state-scoped,
 * not responsive, and emits once.
 *
 * Derivation rules are identical to the PHP side; keep the two in lockstep.
 */
import { boxShadowValue, withBoxShadowDefaults } from '../box-shadow';

/**
 * Resolve a four-side spacing bundle to a CSS "T R B L" string for a device.
 * Mirrors `CssHelpers::spacing_value()`.
 *
 * @param {Object} bundle Spacing bundle.
 * @param {string} device desktop|tablet|mobile.
 * @return {string} CSS shorthand, or ''.
 */
function spacing( bundle = {}, device = 'desktop' ) {
	if ( ! bundle || 'object' !== typeof bundle ) {
		return '';
	}
	const unit = 'string' === typeof bundle.unit ? bundle.unit : 'px';
	let sides = null;
	if ( bundle[ device ] && 'object' === typeof bundle[ device ] ) {
		sides = bundle[ device ];
	} else if ( bundle.value && 'object' === typeof bundle.value ) {
		sides = bundle.value;
	}
	if ( ! sides ) {
		return '';
	}
	const { top = '', right = '', bottom = '', left = '' } = sides;
	if ( '' === top && '' === right && '' === bottom && '' === left ) {
		return '';
	}
	const side = ( v ) => `${ '' === v || null === v || undefined === v ? '0' : v }${ unit }`;
	return `${ side( top ) } ${ side( right ) } ${ side( bottom ) } ${ side( left ) }`;
}

/**
 * Normal's shipped corner radius. Mirrors `AttributeGenerators::corner_radius()`;
 * `verify-image-video.php` pins the two to the same number, and the stylesheet's
 * own fallback (`style.scss`) to it as well.
 *
 * Hover has no default of its own: unset, it inherits Normal's.
 *
 * @type {Object}
 */
export const IMAGE_RADIUS_DEFAULT = {
	value: { top: '4', right: '4', bottom: '4', left: '4' },
	unit: 'px',
};

/**
 * A state's radius bundle as the panel should show it and the canvas should draw it.
 *
 * A Normal radius with no corner set takes the default — the mirror of the merge
 * `GalleryOptions::normalize_image_video()` applies, which is what keeps a gallery
 * saved under the old bare-unit default from showing 0 in the control while the page
 * draws the default. An explicit 0 is a value and is kept. Hover is returned as it
 * is: unset means "follow Normal", and filling it would pin it.
 *
 * @param {Object} [bundle] The stored radius bundle.
 * @param {string} [state]  'normal' | 'hover'.
 * @return {Object} Bundle to read and draw.
 */
export function radiusFor( bundle, state = 'normal' ) {
	if ( '' !== spacing( bundle || {} ) ) {
		return bundle;
	}
	return 'normal' === state ? IMAGE_RADIUS_DEFAULT : bundle || { unit: 'px' };
}

/**
 * Add one state's custom properties (border, radius, shadow). None of them is
 * responsive, so each emits once.
 *
 * @param {Object} vars   Var map (mutated).
 * @param {Object} state  Per-state style bundle.
 * @param {string} suffix '' for normal, '-hover' for hover.
 * @return {void}
 */
function stateVars( vars, state = {}, suffix = '' ) {
	const border = state.border || {};
	if ( border.style && 'none' !== border.style ) {
		vars[ `--sp-shaped-gallery-iv-bd-style${ suffix }` ] = border.style;
		if ( border.color ) {
			vars[ `--sp-shaped-gallery-iv-bd-color${ suffix }` ] = border.color;
		}
		const width = spacing( state.borderWidth || {} );
		if ( '' !== width ) {
			vars[ `--sp-shaped-gallery-iv-bd-width${ suffix }` ] = width;
		}
	}

	const radius = spacing( radiusFor( state.borderRadius, suffix ? 'hover' : 'normal' ) );
	if ( '' !== radius ) {
		vars[ `--sp-shaped-gallery-iv-radius${ suffix }` ] = radius;
	}

	/*
	 * Filled from the shipped default first, matching the merge
	 * `GalleryOptions::normalize_image_video()` applies server-side: block attribute
	 * defaults are shallow, so a gallery with a stored `imageVideo` object never
	 * receives the nested `boxShadow` default and the canvas would draw no shadow
	 * while the front end drew one.
	 */
	if ( state.boxShadowEnable ) {
		const shadow = boxShadowValue( withBoxShadowDefaults( state.boxShadow ) );
		if ( '' !== shadow ) {
			vars[ `--sp-shaped-gallery-iv-shadow${ suffix }` ] = shadow;
		}
	}
}

/**
 * Whether the image preloader is active (mirrors
 * `GalleryOptions::preloader_active()`).
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} Whether the placeholder class applies.
 */
function isPreloaderActive( attributes ) {
	const iv = attributes.imageVideo ?? {};
	return !! iv.lazyLoad && !! iv.imagePreloader;
}

/**
 * Whether a hover animation is active (mirrors
 * `GalleryOptions::hover_animation_active()`).
 *
 * @param {Object} attributes Block attributes.
 * @return {boolean} Whether the animation class / duration var apply.
 */
function isHoverAnimationActive( attributes ) {
	return 'none' !== ( attributes.imageVideo?.hoverAnimation ?? 'none' );
}

/**
 * Build the Image & Video CSS-custom-property style object for the editor preview.
 *
 * @param {Object} attributes Block attributes (imageVideo, margin, layout).
 * @param {string} device     desktop|tablet|mobile (active editor device).
 * @return {Object} React style object of `--sp-shaped-gallery-iv-*` custom properties.
 */
export function imageVideoStyle( attributes = {}, device = 'desktop' ) {
	const iv = attributes.imageVideo ?? {};
	const style = iv.style ?? {};
	const vars = {};

	stateVars( vars, style.normal || {}, '' );
	stateVars( vars, style.hover || {}, '-hover' );

	// Per-item margin is responsive → device-resolved value in every slot.
	const margin = spacing( attributes.margin || {}, device );
	if ( '' !== margin ) {
		vars[ '--sp-shaped-gallery-iv-mg' ] = margin;
		vars[ '--sp-shaped-gallery-iv-mg-t' ] = margin;
		vars[ '--sp-shaped-gallery-iv-mg-m' ] = margin;
	}

	if ( undefined !== iv.playIconSize && null !== iv.playIconSize ) {
		vars[ '--sp-shaped-gallery-iv-play' ] = `${ Math.max(
			12,
			Math.min( 120, parseInt( iv.playIconSize, 10 ) || 48 )
		) }px`;
	}

	// Unitless — the stylesheet multiplies it (`calc(var(…) * 1ms)`). The clamp and
	// the 500 fallback are the ones `GalleryOptions::normalize_image_video()` applies,
	// because a preview that clamped differently from the server would draw a
	// duration the front end never renders: 500 only for an absent value, and an
	// explicit 0 (or anything PHP's `(int)` reads as 0) stays 0.
	if ( isHoverAnimationActive( attributes ) ) {
		vars[ '--sp-shaped-gallery-iv-dur' ] =
			null === ( iv.animationDuration ?? null )
				? 500
				: Math.max( 0, Math.min( 2000, parseInt( iv.animationDuration, 10 ) || 0 ) );
	}

	return vars;
}

/**
 * Editor mirror of LayoutRenderer's Image & Video container modifier classes
 * (hover animation, preloader placeholder, play-icon reveal).
 *
 * An album's canvas passes the capability map's answer (`clampAttributes()`), so
 * a Pro animation it stored is drawn as None, as the page draws it.
 *
 * The preloader's `is-js` marker is deliberately NOT mirrored: the placeholder CSS
 * requires it, and the editor has no load-watching runtime to clear it, so the
 * placeholder would stay inert over every tile.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} Space-joined class list ('' when none apply).
 */
export function imageVideoClasses( attributes = {} ) {
	const iv = attributes.imageVideo ?? {};
	const classes = [];

	if ( isHoverAnimationActive( attributes ) ) {
		classes.push( `sp-shaped-gallery--hv-${ iv.hoverAnimation }` );
	}
	if ( isPreloaderActive( attributes ) ) {
		classes.push( 'sp-shaped-gallery--preloader' );
	}
	if ( iv.displayIconOnHover ) {
		classes.push( 'sp-shaped-gallery--play-hover' );
	}

	return classes.join( ' ' );
}
