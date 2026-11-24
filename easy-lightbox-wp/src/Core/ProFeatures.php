<?php
/**
 * The capability map: what ShapedGallery Pro adds, and what this build does instead.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Core;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Reads `pro-features.json` — the one map of every Pro capability this build shows
 * locked — and answers from it for the renderer, the REST layer and the editor.
 *
 * ## One map, read by both halves (§26)
 *
 * The JSON beside this class is the source. PHP reads it here; the block and
 * dashboard bundles import the same file (`app/components/pro/features.js`), so
 * neither side keeps its own list of which values are Pro's. Copy — the titles and
 * sentences of the upsell notes — is presentation and lives in that JS module,
 * where it is translated in the bundle that draws it (§15).
 *
 * Each entry, keyed by feature id:
 *
 *  - `scope`     `album` or `gallery` (a block's attributes, told apart by its
 *                provider — {@see self::scope_of()}), or `dashboard` (an action,
 *                with no attribute, wherever it is drawn — the dashboard's Add to
 *                Album, or Add Galleries' On Pages in the album editor);
 *  - `surfaces`  where the lock is drawn — a contract for the editor and its tests;
 *  - `attribute` dotted path into the block's attributes; a `*` segment walks every
 *                item of a list (`items.*.coverImage`);
 *  - `free`      what this build offers, its FIRST value being what a locked value
 *                renders as;
 *  - `locked`    the Pro values: a list, or `*` for "anything set" (an image id, a
 *                switch — {@see self::is_blank()});
 *  - `onLocked`  `fallback` renders the first free value in its place; `deny`
 *                refuses outright and has no fallback.
 *
 * ## Render-time only: saved content is never rewritten
 *
 * {@see self::clamp()} returns the copy one render uses. Nothing here writes a
 * post. A site moves between builds with no migration (§1b), so its Pro choices
 * must be where it left them: a Metro album saved in Pro is drawn as Grid here and
 * is Metro again the day Pro is back. The editor keeps the same rule — it previews
 * the clamped value and never stores it.
 *
 * ## `deny` fails closed
 *
 * A password-protected album is not a public album with its password removed;
 * turning it into its free neighbour would publish what its author locked. So
 * `deny` has no fallback by construction, and a caller renders nothing in its place
 * ({@see self::denied_by()}).
 *
 * ## The tier
 *
 * {@see self::premium_active()} is the one answer, with no filter — a hook that
 * unlocks Pro is a licence bypass wearing an extension seam's clothes. While THIS
 * copy runs it is `false` in practice, because the free bootstrap stands down
 * whenever Pro is active (§1b). It exists so every caller asks one question in one
 * place, and so the reconciled Pro tree has one line to change. An unknown feature
 * id, a malformed entry and an unreadable map all count as LOCKED.
 *
 * @since 1.2.4
 */
final class ProFeatures {

	/**
	 * The map.
	 *
	 * @var string
	 */
	const FILE = __DIR__ . '/pro-features.json';

	/**
	 * Where a feature applies.
	 *
	 * @var string[]
	 */
	const SCOPES = array( 'album', 'gallery', 'dashboard' );

	/**
	 * What a locked value does.
	 *
	 * @var string[]
	 */
	const ACTIONS = array( 'fallback', 'deny' );

	/**
	 * Error code of a refused Pro action ({@see self::guard()}).
	 *
	 * @var string
	 */
	const ERROR = 'shaped_gallery_pro_feature';

	/**
	 * The map as read, once per request.
	 *
	 * @var array<string,array<string,mixed>>|null
	 */
	private static $features = null;

	/**
	 * Whether ShapedGallery Pro is the build running.
	 *
	 * @return bool
	 */
	public static function premium_active(): bool {
		if ( function_exists( 'shaped_gallery_premium_is_active' ) ) {
			return (bool) shaped_gallery_premium_is_active();
		}

		return defined( 'SHAPED_GALLERY_PRO_VERSION' );
	}

	/**
	 * Every valid entry of the map, keyed by feature id.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function features(): array {
		if ( null === self::$features ) {
			self::$features = self::load( self::FILE );
		}

		return self::$features;
	}

	/**
	 * Read and validate a map file. A file that cannot be read gives an empty map
	 * and a malformed entry is dropped — both of which leave its feature LOCKED.
	 *
	 * @param string $file Path.
	 * @return array<string,array<string,mixed>>
	 */
	public static function load( string $file ): array {
		$data = is_readable( $file ) ? wp_json_file_decode( $file, array( 'associative' => true ) ) : null;
		if ( ! is_array( $data ) ) {
			return array();
		}

		$features = array();
		foreach ( $data as $id => $entry ) {
			if ( is_string( $id ) && '' !== $id && self::valid( $entry ) ) {
				$entry['surfaces'] = array_values( array_filter( (array) ( $entry['surfaces'] ?? array() ), 'is_string' ) );
				$features[ $id ]   = $entry;
			}
		}

		return $features;
	}

	/**
	 * One feature's entry.
	 *
	 * @param string $id Feature id.
	 * @return array<string,mixed>|null Null for an id the map does not hold.
	 */
	public static function feature( string $id ): ?array {
		return self::features()[ $id ] ?? null;
	}

	/**
	 * Whether a feature is out of reach in this build. An unknown id is.
	 *
	 * @param string $id Feature id.
	 * @return bool
	 */
	public static function is_locked( string $id ): bool {
		return null === self::feature( $id ) || ! self::premium_active();
	}

	/**
	 * Whether one value of a feature is out of reach in this build.
	 *
	 * @param string $id    Feature id.
	 * @param mixed  $value Value.
	 * @return bool
	 */
	public static function locks_value( string $id, $value ): bool {
		$feature = self::feature( $id );
		if ( null === $feature ) {
			return true;
		}

		return ! self::premium_active() && self::is_pro_value( $feature, $value );
	}

	/**
	 * The values this build offers as working choices for one feature: its free
	 * values, plus its listed Pro values when Pro is the build running. The twin of
	 * `availableValues()` in `app/components/pro/features.js`.
	 *
	 * @param string $id Feature id.
	 * @return array Values ([] for an unknown id).
	 */
	public static function available( string $id ): array {
		$feature = self::feature( $id );
		if ( null === $feature ) {
			return array();
		}

		return self::premium_active() && is_array( $feature['locked'] )
			? array_merge( $feature['free'], $feature['locked'] )
			: $feature['free'];
	}

	/**
	 * Which scope a block's attributes belong to.
	 *
	 * @param array $attrs Block attributes.
	 * @return string `album` or `gallery`.
	 */
	public static function scope_of( array $attrs ): string {
		return GalleryMeta::ALBUM_PROVIDER === ( $attrs['provider'] ?? '' ) ? 'album' : 'gallery';
	}

	/**
	 * The attributes one render uses: every locked `fallback` value of the block's
	 * scope replaced by its feature's first free value. Keys the block does not
	 * carry are not added, nothing else is touched, and a `deny` value is left as
	 * it is — {@see self::denied_by()} answers for it.
	 *
	 * @param array $attrs Block attributes.
	 * @return array
	 */
	public static function clamp( array $attrs ): array {
		if ( self::premium_active() ) {
			return $attrs;
		}

		$scope = self::scope_of( $attrs );
		foreach ( self::features() as $feature ) {
			if ( $scope === $feature['scope'] && 'fallback' === $feature['onLocked'] ) {
				$attrs = self::fall_back( $attrs, explode( '.', (string) $feature['attribute'] ), $feature );
			}
		}

		return $attrs;
	}

	/**
	 * The `deny` feature that refuses this block, if any.
	 *
	 * @param array $attrs Block attributes.
	 * @return string Feature id, or '' when nothing refuses it.
	 */
	public static function denied_by( array $attrs ): string {
		if ( self::premium_active() ) {
			return '';
		}

		$scope = self::scope_of( $attrs );
		foreach ( self::features() as $id => $feature ) {
			if ( $scope !== $feature['scope'] || 'deny' !== $feature['onLocked'] ) {
				continue;
			}
			foreach ( self::values_at( $attrs, explode( '.', (string) $feature['attribute'] ) ) as $value ) {
				if ( self::is_pro_value( $feature, $value ) ) {
					return $id;
				}
			}
		}

		return '';
	}

	/**
	 * A REST handler's answer for a Pro action: `true` to go on, or a 403.
	 *
	 * @param string $id Feature id.
	 * @return bool|\WP_Error True, or the error to return.
	 */
	public static function guard( string $id ) {
		if ( ! self::is_locked( $id ) ) {
			return true;
		}

		return new \WP_Error(
			self::ERROR,
			__( 'This feature needs ShapedGallery Pro.', 'easy-lightbox-wp' ),
			array(
				'status'  => 403,
				'feature' => $id,
			)
		);
	}

	/**
	 * Whether a map entry is one this class can act on.
	 *
	 * @param mixed $entry Decoded entry.
	 * @return bool
	 */
	private static function valid( $entry ): bool {
		if ( ! is_array( $entry ) ) {
			return false;
		}

		$scope     = $entry['scope'] ?? null;
		$action    = $entry['onLocked'] ?? null;
		$attribute = $entry['attribute'] ?? null;
		$free      = $entry['free'] ?? null;
		$locked    = $entry['locked'] ?? null;

		if ( ! in_array( $scope, self::SCOPES, true ) || ! in_array( $action, self::ACTIONS, true ) ) {
			return false;
		}
		if ( ! is_array( $free ) || ! ( is_array( $locked ) || '*' === $locked ) ) {
			return false;
		}
		// An action has no attribute; a block's feature has one, ending in a key.
		if ( ( 'dashboard' === $scope ) !== ( null === $attribute ) ) {
			return false;
		}
		if ( null !== $attribute && ( ! is_string( $attribute ) || ! preg_match( '/^(?:[A-Za-z0-9_]+|\*)(?:\.(?:[A-Za-z0-9_]+|\*))*$/', $attribute ) || '*' === substr( $attribute, -1 ) ) ) {
			return false;
		}
		// A fallback needs a value to fall back to, and it must not itself be Pro's.
		if ( 'fallback' === $action && ( ! $free || self::is_pro_value( $entry, $free[0] ) ) ) {
			return false;
		}
		// No value is both free and Pro's.
		foreach ( $free as $value ) {
			if ( self::is_pro_value( $entry, $value ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Whether a value is one of the feature's Pro values.
	 *
	 * @param array $feature Entry.
	 * @param mixed $value   Value.
	 * @return bool
	 */
	private static function is_pro_value( array $feature, $value ): bool {
		if ( '*' === $feature['locked'] ) {
			return ! self::is_blank( $value );
		}

		return in_array( $value, (array) $feature['locked'], true );
	}

	/**
	 * Whether a value is "not set" — what `*` means is anything but. Mirrored by
	 * `isBlank()` in `app/components/pro/features.js`.
	 *
	 * @param mixed $value Value.
	 * @return bool
	 */
	private static function is_blank( $value ): bool {
		return null === $value || false === $value || '' === $value || '0' === $value || 0 === $value || 0.0 === $value;
	}

	/**
	 * Replace every locked value at a path by the feature's first free value.
	 *
	 * @param mixed    $node    Attributes, or a branch of them.
	 * @param string[] $path    Remaining path segments.
	 * @param array    $feature Entry.
	 * @return mixed
	 */
	private static function fall_back( $node, array $path, array $feature ) {
		$key = array_shift( $path );
		if ( ! is_array( $node ) || null === $key ) {
			return $node;
		}

		if ( '*' === $key ) {
			foreach ( $node as $index => $child ) {
				$node[ $index ] = self::fall_back( $child, $path, $feature );
			}
			return $node;
		}

		if ( ! array_key_exists( $key, $node ) ) {
			return $node;
		}

		if ( ! $path ) {
			if ( self::is_pro_value( $feature, $node[ $key ] ) ) {
				$node[ $key ] = $feature['free'][0];
			}
			return $node;
		}

		$node[ $key ] = self::fall_back( $node[ $key ], $path, $feature );
		return $node;
	}

	/**
	 * Every value found at a path.
	 *
	 * @param mixed    $node Attributes, or a branch of them.
	 * @param string[] $path Path segments.
	 * @return array
	 */
	private static function values_at( $node, array $path ): array {
		if ( ! $path ) {
			return array( $node );
		}

		$key = array_shift( $path );
		if ( ! is_array( $node ) ) {
			return array();
		}

		if ( '*' === $key ) {
			$values = array();
			foreach ( $node as $child ) {
				$values = array_merge( $values, self::values_at( $child, $path ) );
			}
			return $values;
		}

		return array_key_exists( $key, $node ) ? self::values_at( $node[ $key ], $path ) : array();
	}
}
