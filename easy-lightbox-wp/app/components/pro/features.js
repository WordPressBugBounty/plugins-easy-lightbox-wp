/**
 * The capability map, on the editor's side (§26).
 *
 * `src/Core/pro-features.json` is the ONE map of the Pro capabilities this build
 * shows locked. `Core\ProFeatures` reads it on the server and this module imports
 * the very same file, so neither half keeps its own list of which values are
 * Pro's. What lives here and nowhere else is presentation: the upsell copy, and
 * the tier as the payload reports it.
 *
 * Everything here is presentation. The server is the authority — it clamps and
 * refuses on its own (`ProFeatures::clamp()`, `denied_by()`, `guard()`) — so a
 * lock drawn here only tells the user, before they try, what the server would do.
 *
 * **The tier defaults CLOSED.** Like `ready-patterns/tier.js` and unlike the module
 * flags (§6.9), a missing or mangled payload locks everything: an absent flag must
 * never unlock Pro, and the server would refuse anyway. It rides nested
 * (`proFeatures.premium`) because `wp_localize_script()` stringifies a top-level
 * `false` to "", and only a real `true` opens it.
 *
 * **Preview, never store.** `clampAttributes()` mirrors `ProFeatures::clamp()` so
 * the canvas draws what the page will (§18). It returns a copy for drawing; an
 * editor must never write its result back, or a site that returns to Pro would
 * find its Metro album saved as Grid (§1b).
 */
import { __, sprintf } from '@wordpress/i18n';

import MAP from '../../../src/Core/pro-features.json';
import { albumUpgradeUrl } from './upgrade';

/**
 * Feature ids, so a caller names one without a string literal of its own.
 */
export const FEATURE = Object.freeze( {
	ALBUM_PRO_LAYOUTS: 'albumProLayouts',
	ALBUM_COVER_IMAGE: 'albumCoverImage',
	ALBUM_ASPECT_RATIO: 'albumAspectRatio',
	ALBUM_STACKED_COVERS: 'albumStackedCovers',
	ALBUM_HOVER_ANIMATION: 'albumHoverAnimation',
	ALBUM_PASSWORD_VISIBILITY: 'albumPasswordVisibility',
	ALBUM_BULK_ADD: 'albumBulkAdd',
	ALBUM_PAGE_GALLERIES: 'albumPageGalleries',
	GALLERY_PRO_LAYOUTS: 'galleryProLayouts',
	GALLERY_CATEGORY_FILTER: 'galleryCategoryFilter',
	GALLERY_IMAGE_SEARCH: 'galleryImageSearch',
} );

/** `GalleryMeta::ALBUM_PROVIDER`: the provider that makes a block an album. */
export const ALBUM_PROVIDER = 'galleries';

const SCOPES = [ 'album', 'gallery', 'dashboard' ];
const ACTIONS = [ 'fallback', 'deny' ];
const PATH = /^(?:[A-Za-z0-9_]+|\*)(?:\.(?:[A-Za-z0-9_]+|\*))*$/;

/**
 * Whether a value is "not set" — what a `*` lock means is anything but. Mirrors
 * `ProFeatures::is_blank()`; an absent key is blank too.
 *
 * @param {*} value Value.
 * @return {boolean} True for undefined, null, false, '', '0' and 0.
 */
export function isBlank( value ) {
	return undefined === value || null === value || false === value || '' === value || '0' === value || 0 === value;
}

/**
 * Whether a value is one of a feature's Pro values.
 *
 * @param {Object} entry Map entry.
 * @param {*}      value Value.
 * @return {boolean} True when Pro's.
 */
function isProValue( entry, value ) {
	return '*' === entry.locked ? ! isBlank( value ) : entry.locked.includes( value );
}

/**
 * Whether a map entry is one this module can act on — `ProFeatures::valid()`'s
 * rules, so both halves drop the same malformed entry and leave it locked.
 *
 * @param {*} entry Decoded entry.
 * @return {boolean} True when valid.
 */
function isValid( entry ) {
	if ( ! entry || 'object' !== typeof entry || Array.isArray( entry ) ) {
		return false;
	}
	const { scope, onLocked, free, locked } = entry;
	const attribute = entry.attribute ?? null;
	if ( ! SCOPES.includes( scope ) || ! ACTIONS.includes( onLocked ) ) {
		return false;
	}
	if ( ! Array.isArray( free ) || ! ( Array.isArray( locked ) || '*' === locked ) ) {
		return false;
	}
	if ( ( 'dashboard' === scope ) !== ( null === attribute ) ) {
		return false;
	}
	if ( null !== attribute && ( 'string' !== typeof attribute || ! PATH.test( attribute ) || attribute.endsWith( '*' ) ) ) {
		return false;
	}
	if ( 'fallback' === onLocked && ( ! free.length || isProValue( entry, free[ 0 ] ) ) ) {
		return false;
	}
	return ! free.some( ( value ) => isProValue( entry, value ) );
}

/**
 * The valid entries of a raw map, frozen.
 *
 * @param {*} raw Decoded map.
 * @return {Object} Entries keyed by feature id.
 */
export function loadFeatures( raw ) {
	const features = {};
	if ( raw && 'object' === typeof raw && ! Array.isArray( raw ) ) {
		Object.entries( raw ).forEach( ( [ id, entry ] ) => {
			if ( id && isValid( entry ) ) {
				features[ id ] = Object.freeze( {
					...entry,
					attribute: entry.attribute ?? null,
					surfaces: Object.freeze(
						( Array.isArray( entry.surfaces ) ? entry.surfaces : [] ).filter(
							( surface ) => 'string' === typeof surface
						)
					),
					free: Object.freeze( [ ...entry.free ] ),
					locked: Array.isArray( entry.locked ) ? Object.freeze( [ ...entry.locked ] ) : entry.locked,
				} );
			}
		} );
	}
	return Object.freeze( features );
}

/** The map. */
export const FEATURES = loadFeatures( MAP );

/**
 * Whether ShapedGallery Pro is the build running. CLOSED by default: only a real
 * `true` on the payload opens it.
 *
 * @return {boolean} Whether Pro capabilities are available.
 */
export function isPremium() {
	const data = window.shaped_gallery_data || window.shaped_gallery_admin || {};
	return true === data.proFeatures?.premium;
}

/**
 * One feature's entry.
 *
 * @param {string} id Feature id.
 * @return {Object|null} Entry, or null for an id the map does not hold.
 */
export function getFeature( id ) {
	return Object.prototype.hasOwnProperty.call( FEATURES, id ) ? FEATURES[ id ] : null;
}

/**
 * Whether a feature is out of reach. An unknown id always is.
 *
 * @param {string} id Feature id.
 * @return {boolean} True when locked.
 */
export function isLocked( id ) {
	return ! getFeature( id ) || ! isPremium();
}

/**
 * Whether one value of a feature is out of reach.
 *
 * @param {string} id    Feature id.
 * @param {*}      value Value.
 * @return {boolean} True when locked.
 */
export function isLockedValue( id, value ) {
	const entry = getFeature( id );
	return ! entry || ( ! isPremium() && isProValue( entry, value ) );
}

/**
 * The values a control may offer as working choices.
 *
 * @param {string} id Feature id.
 * @return {Array} Free values, plus the listed Pro values when Pro is running.
 */
export function availableValues( id ) {
	const entry = getFeature( id );
	if ( ! entry ) {
		return [];
	}
	return isPremium() && Array.isArray( entry.locked ) ? [ ...entry.free, ...entry.locked ] : [ ...entry.free ];
}

/**
 * The listed Pro values of a feature — what a control draws as locked choices.
 *
 * @param {string} id Feature id.
 * @return {Array} Pro values ([] for a `*` lock or an unknown id).
 */
export function lockedValues( id ) {
	const entry = getFeature( id );
	return entry && Array.isArray( entry.locked ) ? [ ...entry.locked ] : [];
}

/**
 * Which scope a block's attributes belong to — `ProFeatures::scope_of()`.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} 'album' or 'gallery'.
 */
export function scopeOf( attributes ) {
	return ALBUM_PROVIDER === attributes?.provider ? 'album' : 'gallery';
}

/**
 * A copy of `node` with one key replaced, keeping an array an array.
 *
 * @param {Object|Array} node  Branch.
 * @param {string}       key   Key.
 * @param {*}            value New value.
 * @return {Object|Array} Copy.
 */
function withKey( node, key, value ) {
	if ( Array.isArray( node ) ) {
		const copy = node.slice();
		copy[ key ] = value;
		return copy;
	}
	return { ...node, [ key ]: value };
}

/**
 * Replace every locked value at a path by the feature's first free value. A branch
 * that changes nothing is returned as the same object.
 *
 * @param {*}        node  Attributes, or a branch of them.
 * @param {string[]} path  Remaining path segments.
 * @param {Object}   entry Map entry.
 * @return {*} The branch, replaced where locked.
 */
function fallBack( node, path, entry ) {
	if ( ! node || 'object' !== typeof node || ! path.length ) {
		return node;
	}
	const [ key, ...rest ] = path;

	if ( '*' === key ) {
		let out = node;
		Object.keys( node ).forEach( ( index ) => {
			const child = fallBack( node[ index ], rest, entry );
			if ( child !== node[ index ] ) {
				out = withKey( out, index, child );
			}
		} );
		return out;
	}

	if ( ! Object.prototype.hasOwnProperty.call( node, key ) ) {
		return node;
	}
	if ( ! rest.length ) {
		return isProValue( entry, node[ key ] ) ? withKey( node, key, entry.free[ 0 ] ) : node;
	}
	const child = fallBack( node[ key ], rest, entry );
	return child === node[ key ] ? node : withKey( node, key, child );
}

/**
 * Every value found at a path.
 *
 * @param {*}        node Attributes, or a branch of them.
 * @param {string[]} path Path segments.
 * @return {Array} Values.
 */
function valuesAt( node, path ) {
	if ( ! path.length ) {
		return [ node ];
	}
	if ( ! node || 'object' !== typeof node ) {
		return [];
	}
	const [ key, ...rest ] = path;
	if ( '*' === key ) {
		return Object.keys( node ).flatMap( ( index ) => valuesAt( node[ index ], rest ) );
	}
	return Object.prototype.hasOwnProperty.call( node, key ) ? valuesAt( node[ key ], rest ) : [];
}

/**
 * The attributes the page will render — `ProFeatures::clamp()`, for the canvas to
 * draw. Never store the result (see the module docblock).
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} The same object when nothing is locked, else a copy.
 */
export function clampAttributes( attributes ) {
	if ( ! attributes || 'object' !== typeof attributes || isPremium() ) {
		return attributes;
	}
	const scope = scopeOf( attributes );
	return Object.values( FEATURES ).reduce(
		( out, entry ) =>
			scope === entry.scope && 'fallback' === entry.onLocked
				? fallBack( out, entry.attribute.split( '.' ), entry )
				: out,
		attributes
	);
}

/**
 * The `deny` feature that refuses this block — `ProFeatures::denied_by()`.
 *
 * @param {Object} attributes Block attributes.
 * @return {string} Feature id, or '' when nothing refuses it.
 */
export function deniedBy( attributes ) {
	if ( ! attributes || 'object' !== typeof attributes || isPremium() ) {
		return '';
	}
	const scope = scopeOf( attributes );
	const hit = Object.entries( FEATURES ).find(
		( [ , entry ] ) =>
			scope === entry.scope &&
			'deny' === entry.onLocked &&
			valuesAt( attributes, entry.attribute.split( '.' ) ).some( ( value ) => isProValue( entry, value ) )
	);
	return hit ? hit[ 0 ] : '';
}

/**
 * The upsell note's copy for one feature: the title names the feature, and one
 * short sentence says what Pro adds — the card floats 280px wide beside the
 * control, so it reads at a glance (`pro-features.test.js` holds each to one
 * sentence). Each string is a literal `__()` so it is extracted (§15).
 *
 * @param {string} id            Feature id.
 * @param {Object} options       Options.
 * @param {string} options.label A layout's display name, for the layout features.
 * @return {{title: string, description: string}} Copy.
 */
function copyFor( id, { label = '' } = {} ) {
	switch ( id ) {
		case FEATURE.ALBUM_PRO_LAYOUTS:
			return {
				title: label
					? sprintf(
							/* translators: %s: layout name, e.g. "Metro". */
							__( '%s layout is a Pro feature', 'easy-lightbox-wp' ),
							label
					  )
					: __( 'This album layout is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Use Carousel, Metro, Justified or Staggered.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_COVER_IMAGE:
			return {
				title: __( 'Custom cover images are a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Choose your own cover for each gallery.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_ASPECT_RATIO:
			return {
				title: __( 'Aspect Ratio is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Crop every cover to the same shape.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_STACKED_COVERS:
			return {
				title: __( 'Stacked Covers is a Pro feature', 'easy-lightbox-wp' ),
				// Pro's Stacked Covers comes with Stack Style and Stack Color.
				description: __( 'Stack each cover, in your own style and color.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_HOVER_ANIMATION:
			return {
				title: __( 'More hover animations are a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Zoom, lift, tilt or color-pop each cover.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_PASSWORD_VISIBILITY:
			return {
				title: __( 'Password-protected albums are a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Ask for a password before the album opens.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_BULK_ADD:
			return {
				title: __( 'Add to Album is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Add the selection to an existing album.', 'easy-lightbox-wp' ),
			};
		case FEATURE.ALBUM_PAGE_GALLERIES:
			return {
				title: __( 'Galleries on pages are a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Add galleries built on your pages to an album.', 'easy-lightbox-wp' ),
			};
		case FEATURE.GALLERY_PRO_LAYOUTS:
			return {
				title: label
					? sprintf(
							/* translators: %s: layout name, e.g. "Metro". */
							__( '%s layout is a Pro feature', 'easy-lightbox-wp' ),
							label
					  )
					: __( 'This layout is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Add Metro, Thumbnails, Polaroid, Bento and more.', 'easy-lightbox-wp' ),
			};
		case FEATURE.GALLERY_CATEGORY_FILTER:
			return {
				title: __( 'Category Filter is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Let visitors filter the gallery by category.', 'easy-lightbox-wp' ),
			};
		case FEATURE.GALLERY_IMAGE_SEARCH:
			return {
				title: __( 'Live Image Search is a Pro feature', 'easy-lightbox-wp' ),
				description: __( 'Let visitors find images as they type.', 'easy-lightbox-wp' ),
			};
		default:
			return { title: __( 'This is a Pro feature', 'easy-lightbox-wp' ), description: '' };
	}
}

/**
 * Everything a lock's upsell note draws: `<Feature> is a Pro feature`, one
 * sentence, then "Upgrade to Pro".
 *
 * @param {string} id            Feature id.
 * @param {Object} options       Options.
 * @param {string} options.label A layout's display name, for the layout features.
 * @return {{title: string, description: string, upgradeLabel: string, upgradeUrl: string}} Note.
 */
export function upsell( id, options = {} ) {
	return {
		...copyFor( id, options ),
		upgradeLabel: __( 'Upgrade to Pro', 'easy-lightbox-wp' ),
		upgradeUrl: albumUpgradeUrl(),
	};
}
