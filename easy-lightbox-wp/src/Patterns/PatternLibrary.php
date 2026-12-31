<?php
/**
 * Ready Patterns: the consumer half of the pattern library.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Patterns;

use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumDefaults;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumStyle;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\BlockId;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Core\ProFeatures;
use ShapedPlugin\ShapedGallery\Modules\ReadyPatterns as ReadyPatternsModule;
use WP_Error;

if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Fetches, caches, hardens and imports the remote pattern catalogue.
 *
 * The authoring site runs `shaped-gallery-demo-site-core` and publishes its read
 * routes — the pattern manifest, one pattern's markup, and the Album Demos list;
 * this class is everything on the customer side that is not transport.
 * {@see \ShapedPlugin\ShapedGallery\Rest\PatternController} is the transport, and
 * it is four-line handlers over this — the same split {@see
 * \ShapedPlugin\ShapedGallery\Frontend\GalleryPassword::unlock()} uses, for the
 * same reason: the decisions have to be testable without a request.
 *
 * Four jobs, and each one is a boundary the reference implementation does not
 * draw:
 *
 * 1. **The remote call happens on the server, never in the browser.** Real
 *    Testimonials' library `fetch()`es the provider straight from the editor,
 *    which needs the provider's `Access-Control-Allow-Origin: *`, breaks on a
 *    plain-HTTP admin talking to an HTTPS provider, and bakes the provider host
 *    into a shipped JS bundle where a site cannot repoint it. Going through
 *    `wp_safe_remote_*` (CLAUDE.md §13) also means one place to add a timeout,
 *    one place to cache, and one place to sanitize.
 * 2. **The manifest is hardened before it reaches React.** It is third-party
 *    JSON: every string in it ends up in the DOM, and `image` / `url` end up in
 *    an `<img src>` and an `<iframe src>`. The reference passes it through
 *    untouched. {@see self::harden()} rebuilds it key by key against a known
 *    shape and drops anything else.
 * 3. **The cache is a transient with a real invalidation story**, not a JSON file
 *    dropped in `wp-content/uploads`. It is derived data that refetches on
 *    demand, so it belongs with the plugin's other caches — including in
 *    {@see \ShapedPlugin\ShapedGallery\Core\GalleryCache}'s flush allow-list
 *    (§17), which a file in the uploads directory could never join.
 * 4. **The catalogue is narrowed to what this build can offer**, in a pass of
 *    its own ({@see self::restrict()}). The serving site publishes ONE list to
 *    both builds and has no idea which tier is calling, so without it the free
 *    library advertises premium patterns it will refuse and layouts it renders
 *    as something else.
 */
class PatternLibrary {

	/**
	 * Provider REST base, without a trailing slash.
	 *
	 * The demo/serving site's namespace is `shaped-gallery-patterns/v1` and NOT
	 * `shaped-gallery/v1` — that one is this plugin's own
	 * {@see \ShapedPlugin\ShapedGallery\Rest\GalleryController::NAMESPACE}, and the
	 * provider's blanket CORS header matches a whole namespace prefix.
	 *
	 * @var string
	 */
	public const PROVIDER_BASE = 'https://demo.shapedgallery.com/wp-json/shaped-gallery-patterns/v1';

	/**
	 * Transient holding the hardened, restricted manifest.
	 *
	 * Prefixed `shaped_gallery_patterns_` so `GalleryCache::flushable_prefixes()`
	 * can name the family — see this class's doc-block.
	 *
	 * The `_v2` suffix is a cache-buster, not decoration. A site updating from a
	 * build that cached the whole seven-layout catalogue would otherwise keep
	 * serving it for the three days left on that transient, and no amount of new
	 * filtering code runs on a cache hit. Bumping the key is the only
	 * invalidation that needs nothing to fire on upgrade.
	 *
	 * @var string
	 */
	public const CACHE_KEY = 'shaped_gallery_patterns_manifest_v2';

	/**
	 * The pre-`_v2` transient.
	 *
	 * Deleted by {@see self::flush()} alongside the live one so an upgraded site
	 * does not carry an unreachable copy of the old catalogue around until it
	 * expires on its own.
	 *
	 * @var string
	 */
	public const LEGACY_CACHE_KEY = 'shaped_gallery_patterns_manifest';

	/**
	 * Transient holding a failed fetch, so a provider that is down is not retried
	 * on every editor load.
	 *
	 * @var string
	 */
	public const FAIL_KEY = 'shaped_gallery_patterns_fail';

	/**
	 * Transient holding the hardened Album Demos list.
	 *
	 * Its own key rather than a branch of the manifest: the two are separate
	 * provider routes, fetched when their tab is first opened, and one failing
	 * must not blank the other. Same prefix, so Clear Gallery Cache reaches it.
	 *
	 * @var string
	 */
	public const SHOWCASE_CACHE_KEY = 'shaped_gallery_patterns_showcases';

	/**
	 * Transient holding a failed Album Demos fetch.
	 *
	 * @var string
	 */
	public const SHOWCASE_FAIL_KEY = 'shaped_gallery_patterns_showcases_fail';

	/**
	 * Badge slugs an Album Demo may carry.
	 *
	 * The provider's own allow-list (`SP_Shaped_Pattern_Layout_Preview::TAGS`),
	 * restated because the slug becomes a CSS class in the card: anything else
	 * is dropped here rather than trusted to have been validated over there.
	 *
	 * @var string[]
	 */
	public const SHOWCASE_TAGS = array( 'new', 'hot', 'upcoming' );

	/**
	 * This plugin's block namespace.
	 *
	 * Both builds register one block in it, the gallery; any other name in it in an
	 * Album Demo's section is one this build cannot draw ({@see self::section_refused()}).
	 *
	 * @var string
	 */
	private const OWN_NAMESPACE = 'shaped-gallery/';

	/**
	 * Option holding this site's favourited pattern ids.
	 *
	 * Its own option row rather than a `shaped_gallery_settings` branch: it is
	 * per-user-ish scratch state written from the editor, and `Settings::sanitize()`
	 * is an allow-list that would drop it.
	 *
	 * @var string
	 */
	public const FAVOURITES_OPTION = 'shaped_gallery_pattern_favorites';

	/**
	 * Manifest cache lifetime.
	 *
	 * Three days, matching the reference. The catalogue changes when the team
	 * publishes a pattern, which is not something a customer site can be told
	 * about — and the library's Refresh button is the manual escape hatch, so the
	 * clock only has to bound how stale an untouched install gets.
	 *
	 * @var int
	 */
	private const CACHE_TTL = 3 * DAY_IN_SECONDS;

	/**
	 * Negative cache lifetime after an unreachable provider.
	 *
	 * @var int
	 */
	private const FAIL_TTL = 10 * MINUTE_IN_SECONDS;

	/**
	 * Suffix of the transient that marks a list as just refreshed on request.
	 *
	 * Appended to the list's own cache key, so it sits under the purgeable
	 * `shaped_gallery_patterns_` prefix (§17) with no allow-list entry of its own.
	 *
	 * @var string
	 */
	public const REFRESHED_SUFFIX = '_refreshed';

	/**
	 * How long a requested refresh is answered from the cache it just filled.
	 *
	 * @var int
	 */
	private const REFRESH_GAP = MINUTE_IN_SECONDS;

	/**
	 * Outbound request timeout, in seconds.
	 *
	 * @var int
	 */
	private const TIMEOUT = 20;

	/**
	 * Most favourites a site may store.
	 *
	 * The option is written from an authenticated editor request, so this is a
	 * bound on accidental growth rather than on an attacker.
	 *
	 * @var int
	 */
	private const MAX_FAVOURITES = 500;

	/**
	 * Most galleries one Album Demo insert may create.
	 *
	 * The same bound `POST /albums` puts on an album's galleries.
	 *
	 * @var int
	 */
	private const MAX_ALBUM_GALLERIES = 100;

	/**
	 * Saves an inserted Album Demo as this site's own posts.
	 *
	 * @var AlbumImport
	 */
	private AlbumImport $importer;

	/**
	 * Constructor.
	 *
	 * @param AlbumImport|null $importer Injected for tests; defaults to a new one.
	 */
	public function __construct( ?AlbumImport $importer = null ) {
		$this->importer = $importer ?? new AlbumImport();
	}

	/**
	 * Whether the library is available at all.
	 *
	 * The module switch is the one answer (§6.9). Off means the REST routes 403
	 * and the editor never draws the button — the render side is what enforces it,
	 * the editor read is a courtesy.
	 *
	 * @return bool
	 */
	public static function is_enabled(): bool {
		return ReadyPatternsModule::is_enabled();
	}

	/**
	 * Whether the premium build is active on this site.
	 *
	 * Always `false` in practice while THIS copy is executing, and that is not a
	 * dead branch — it is the honest answer. The two plugins never run together
	 * (§6.21: the free bootstrap returns before its own autoloader the moment it
	 * sees Pro active), so if this file is running, Pro is not. The method exists
	 * anyway for two reasons: it states the tier in one place instead of spreading
	 * a bare `false` through the gate, and it is the single line that has to
	 * differ when the two `src/` trees are reconciled — Pro's copy answers `true`
	 * and every caller here is then already correct.
	 *
	 * There is deliberately NO filter. A hook that unlocks premium patterns is a
	 * licence bypass wearing an extension seam's clothes.
	 *
	 * The answer is {@see ProFeatures::premium_active()}'s — the one tier switch
	 * every Pro lock reads (§26) — so the pattern gate and the album locks can never
	 * disagree about which build is running.
	 *
	 * @return bool
	 */
	public static function premium_active(): bool {
		return ProFeatures::premium_active();
	}

	/**
	 * The layout slugs this build can actually render.
	 *
	 * `GalleryOptions::LAYOUTS` rather than a second list here, because that is the
	 * allow-list `GalleryOptions::normalize()` enforces at render time and the
	 * library must not be able to drift from what an import would produce. It also
	 * needs no tier branch: the Pro tree's copy of that constant carries all seven
	 * layouts, so the same line answers correctly in both builds.
	 *
	 * @return string[]
	 */
	public static function supported_layouts(): array {
		return GalleryOptions::LAYOUTS;
	}

	/**
	 * The provider REST base for this site.
	 *
	 * Overridable the same way as any other provider-host constant in this
	 * codebase: a constant in `wp-config.php` for a site or a staging environment,
	 * a filter for code.
	 *
	 * @return string Base URL, no trailing slash.
	 */
	public static function provider_base(): string {
		$base = defined( 'SHAPED_GALLERY_PATTERNS_URL' ) && is_string( SHAPED_GALLERY_PATTERNS_URL )
			? SHAPED_GALLERY_PATTERNS_URL
			: self::PROVIDER_BASE;

		/**
		 * Filter the Ready Patterns provider REST base.
		 *
		 * @since 1.0.0
		 *
		 * @param string $base Base URL, without a trailing slash.
		 */
		$base = (string) apply_filters( 'shaped_gallery_patterns_provider_base', $base );

		return untrailingslashit( esc_url_raw( $base ) );
	}

	/**
	 * The hardened manifest, from cache unless a refresh is asked for.
	 *
	 * @param bool $force Skip the cache and refetch.
	 * @return array<string,mixed>|WP_Error
	 */
	public function manifest( bool $force = false ) {
		return $this->remember(
			self::CACHE_KEY,
			self::FAIL_KEY,
			$force,
			function () {
				$body = $this->request( 'GET', '/pattern-list' );

				return is_wp_error( $body ) ? $body : $this->restrict( $this->harden( $body ) );
			}
		);
	}

	/**
	 * The hardened Album Demos list, from cache unless a refresh is asked for.
	 *
	 * Album Demos are demo pages the serving site publishes for the album
	 * feature: a card and a live preview each. They are built from galleries saved
	 * on THAT site, which is exactly why they are not patterns — an album points at
	 * posts this site does not have — so what an insert takes is the design
	 * ({@see self::album_style()}) or copies of the galleries
	 * ({@see self::insert_album()}), never the album itself.
	 *
	 * A 404 is an EMPTY list, not a failure. A provider that predates the route
	 * answers `rest_no_route`, and the two plugins ship independently; an error
	 * banner over an empty tab would report a missing feature as a broken one.
	 * Every other failure is an error, negatively cached like the manifest's.
	 *
	 * @param bool $force Skip the cache and refetch.
	 * @return array<string,mixed>|WP_Error
	 */
	public function showcases( bool $force = false ) {
		return $this->remember(
			self::SHOWCASE_CACHE_KEY,
			self::SHOWCASE_FAIL_KEY,
			$force,
			function () {
				$body = $this->request( 'GET', '/album-showcase-list' );

				if ( is_wp_error( $body ) ) {
					$data = $body->get_error_data();
					if ( ! is_array( $data ) || 404 !== ( $data['http_status'] ?? 0 ) ) {
						return $body;
					}
					$body = array();
				}

				return $this->harden_showcases( $body );
			}
		);
	}

	/**
	 * Whether a refresh asked for over REST may skip the cache — at most once a
	 * minute per list.
	 *
	 * The library's Refresh is any author's (`edit_posts`, §4b), and a forced read
	 * is an outbound request the author waits up to TIMEOUT for. Unthrottled, a loop
	 * of them kept PHP workers busy on the provider and the provider busy answering.
	 * Inside the minute the cache the last refresh filled is already as fresh as the
	 * catalogue gets, so it is served instead. The direct `manifest( true )` /
	 * `showcases( true )` calls stay unconditional; only requests pass through here.
	 *
	 * @param string $key The list's cache key (self::CACHE_KEY or self::SHOWCASE_CACHE_KEY).
	 * @return bool True when this request may refetch; it then starts the minute.
	 */
	public function refresh_due( string $key ): bool {
		$marker = $key . self::REFRESHED_SUFFIX;
		if ( false !== get_transient( $marker ) ) {
			return false;
		}

		set_transient( $marker, 1, self::REFRESH_GAP );

		return true;
	}

	/**
	 * Serve a cached provider read, or fetch it and cache the outcome.
	 *
	 * The manifest and the Album Demos list share this, so both get the same
	 * story: a success is cached for CACHE_TTL and clears the negative cache; a
	 * failure is cached for FAIL_TTL, so a provider that is down is not dialled
	 * again on every editor load (each attempt costs the author a TIMEOUT).
	 *
	 * @param string   $key      Transient holding the hardened value.
	 * @param string   $fail_key Transient holding the last failure's message.
	 * @param bool     $force    Skip both caches and refetch.
	 * @param callable $fetch    Returns the hardened value or a WP_Error.
	 * @return array<string,mixed>|WP_Error
	 */
	private function remember( string $key, string $fail_key, bool $force, callable $fetch ) {
		if ( ! $force ) {
			$cached = get_transient( $key );
			if ( is_array( $cached ) ) {
				return $cached;
			}

			// A provider that just failed is not asked again on every editor load.
			$failed = get_transient( $fail_key );
			if ( is_string( $failed ) && '' !== $failed ) {
				return new WP_Error(
					'shaped_gallery_patterns_unavailable',
					$failed,
					array( 'status' => 503 )
				);
			}
		}

		$value = $fetch();
		if ( is_wp_error( $value ) ) {
			set_transient( $fail_key, $value->get_error_message(), self::FAIL_TTL );
			return $value;
		}

		delete_transient( $fail_key );
		set_transient( $key, $value, self::CACHE_TTL );

		return $value;
	}

	/**
	 * One pattern's block markup, hardened for this site, ready to `parse()` in the editor.
	 *
	 * Never cached: it is a single request made when a human clicks Insert, and
	 * the provider bumps a popularity counter on it — caching would both waste a
	 * row per pattern and silently stop reporting imports.
	 *
	 * The markup is the provider's, so it is rebuilt rather than forwarded, like the
	 * manifest and an Album Demo's ({@see self::harden_pattern_markup()}): only
	 * plain gallery blocks come back. Anything else in it — Custom HTML, which would
	 * run in the editor of whoever clicks Insert, a shortcode, an album — is gone.
	 *
	 * @param int $id Pattern post id on the provider.
	 * @return string|WP_Error Block markup.
	 */
	public function import( int $id ) {
		if ( $id < 1 ) {
			return new WP_Error(
				'shaped_gallery_patterns_bad_id',
				__( 'A pattern id is required.', 'easy-lightbox-wp' ),
				array( 'status' => 400 )
			);
		}

		/*
		 * The gate, and it is HERE rather than in the editor because this is the
		 * only half that enforces anything: the library draws a premium row as a
		 * locked card with an upgrade link instead of Insert ({@see ./tier.js}),
		 * but the request is what has to be refused. It also runs before the
		 * outbound call, so a refused id never costs the provider a request or
		 * bumps its import counter.
		 *
		 * The lookup is against the RESTRICTED catalogue ({@see self::restrict()}):
		 * a free row on a layout this build cannot render is absent from it, so it
		 * is refused as not offered. A premium row IS in it — on any layout, as a
		 * teaser — so the `pro` check underneath is what refuses it.
		 */
		if ( ! self::premium_active() ) {
			$manifest = $this->manifest();

			if ( is_wp_error( $manifest ) ) {
				return new WP_Error(
					'shaped_gallery_patterns_tier_unknown',
					__( 'That pattern could not be checked. Refresh the library and try again.', 'easy-lightbox-wp' ),
					array( 'status' => 409 )
				);
			}

			$row = $this->find_row( $manifest, $id );

			if ( null === $row ) {
				return new WP_Error(
					'shaped_gallery_patterns_not_offered',
					__( 'That pattern is not available in this version of ShapedGallery.', 'easy-lightbox-wp' ),
					array( 'status' => 403 )
				);
			}

			if ( ! empty( $row['pro'] ) ) {
				return new WP_Error(
					'shaped_gallery_patterns_pro_only',
					__( 'That pattern is available in ShapedGallery Pro.', 'easy-lightbox-wp' ),
					array( 'status' => 403 )
				);
			}
		}

		$body = $this->request( 'POST', '/single-pattern', array( 'template_id' => $id ) );
		if ( is_wp_error( $body ) ) {
			return $body;
		}

		if ( empty( $body['success'] ) || ! isset( $body['rawData'] ) || ! is_string( $body['rawData'] ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_import_failed',
				isset( $body['message'] ) && is_string( $body['message'] )
					? sanitize_text_field( $body['message'] )
					: __( 'That pattern could not be imported.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		$markup = self::harden_pattern_markup( $body['rawData'] );
		if ( null === $markup ) {
			return new WP_Error(
				'shaped_gallery_patterns_import_failed',
				__( 'That pattern could not be imported.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		return $markup;
	}

	/**
	 * An Album Demo's album design, cleaned, for an empty album in that style.
	 *
	 * What makes "Use style" safe to offer: the provider sends the album's
	 * attributes with its galleries stripped, and {@see AlbumStyle::clean()} keeps
	 * only this block's own attribute keys minus anything that names a post — so the
	 * worst a hostile provider can do is make an album look odd. Never cached, like
	 * `import()`: one request when a human clicks, and the provider counts it.
	 *
	 * @param int $id Showcase post id on the provider.
	 * @return array<string,mixed>|WP_Error Album style.
	 */
	public function album_style( int $id ) {
		if ( $id < 1 ) {
			return new WP_Error(
				'shaped_gallery_patterns_bad_id',
				__( 'An album demo id is required.', 'easy-lightbox-wp' ),
				array( 'status' => 400 )
			);
		}

		$offered = $this->offered_showcase( $id );
		if ( is_wp_error( $offered ) ) {
			return $offered;
		}

		$body = $this->request( 'POST', '/album-style', array( 'showcase_id' => $id ) );
		if ( is_wp_error( $body ) ) {
			return $body;
		}

		$style = ! empty( $body['success'] ) && isset( $body['attributes'] )
			? AlbumStyle::clean( $body['attributes'] )
			: array();

		if ( ! $style ) {
			return new WP_Error(
				'shaped_gallery_patterns_style_failed',
				isset( $body['message'] ) && is_string( $body['message'] )
					? sanitize_text_field( $body['message'] )
					: __( 'That album style could not be loaded.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		if ( self::refuses( self::as_album( $style ) ) ) {
			return self::needs_pro();
		}

		return $style;
	}

	/**
	 * An Album Demo's album, galleries included, hardened for this site.
	 *
	 * The provider exports each gallery the way it exports a pattern (photos as its
	 * absolute URLs, no scope class, no post reference). That is checked again here
	 * rather than trusted: {@see self::harden_gallery_markup()} keeps ONE plain
	 * gallery block per gallery and drops everything else, so nothing in a bundle can
	 * place an album, point at a post, carry a password, or bring any other block.
	 * The design goes through {@see AlbumStyle::clean()} as "Use style" does. The
	 * demo page around the album, when the provider sends it, goes through
	 * {@see AlbumSection::harden()}. Never cached: one request per click, and the
	 * provider counts it.
	 *
	 * **Judged whole, before anything is written.** Each gallery, the design and
	 * every block of the section ({@see self::section_refused()}) go through the one
	 * lock the demo list's digest runs; one refusal refuses the whole demo, as Get
	 * Pro. The section is judged after it is hardened, so what is judged is what
	 * Insert would place.
	 *
	 * @param int $id Showcase post id on the provider.
	 * @return array<string,mixed>|WP_Error `{ name, style, galleries, section }`.
	 */
	public function album_bundle( int $id ) {
		if ( $id < 1 ) {
			return new WP_Error(
				'shaped_gallery_patterns_bad_id',
				__( 'An album demo id is required.', 'easy-lightbox-wp' ),
				array( 'status' => 400 )
			);
		}

		$offered = $this->offered_showcase( $id );
		if ( is_wp_error( $offered ) ) {
			return $offered;
		}

		$body = $this->request( 'POST', '/album-bundle', array( 'showcase_id' => $id ) );
		if ( is_wp_error( $body ) ) {
			return $body;
		}

		$galleries = array();
		$raw       = ! empty( $body['success'] ) && isset( $body['galleries'] ) && is_array( $body['galleries'] ) ? $body['galleries'] : array();

		foreach ( $raw as $gallery ) {
			if ( count( $galleries ) >= self::MAX_ALBUM_GALLERIES ) {
				break;
			}
			if ( ! is_array( $gallery ) || ! isset( $gallery['markup'] ) || ! is_string( $gallery['markup'] ) ) {
				continue;
			}

			$markup = self::harden_gallery_markup( $gallery['markup'] );
			if ( null === $markup ) {
				continue;
			}

			// One gallery this build refuses spoils the whole album: half a demo is
			// not the demo the user previewed.
			$block = parse_blocks( $markup )[0] ?? array();
			if ( self::refuses( isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array() ) ) {
				return self::needs_pro();
			}

			$galleries[] = array(
				'title'            => self::plain_title( $gallery['title'] ?? '' ),
				'description'      => sanitize_textarea_field( (string) ( $gallery['description'] ?? '' ) ),
				'albumTitle'       => self::plain_title( $gallery['albumTitle'] ?? '' ),
				'albumDescription' => sanitize_textarea_field( (string) ( $gallery['albumDescription'] ?? '' ) ),
				'markup'           => $markup,
			);
		}

		if ( ! $galleries ) {
			return new WP_Error(
				'shaped_gallery_patterns_album_failed',
				isset( $body['message'] ) && is_string( $body['message'] )
					? sanitize_text_field( $body['message'] )
					: __( 'That album could not be loaded.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		$style = AlbumStyle::clean( $body['style'] ?? array() );
		if ( self::refuses( self::as_album( $style ) ) ) {
			return self::needs_pro();
		}

		$section = AlbumSection::harden( $body['section'] ?? '' );
		if ( self::section_refused( $section ) ) {
			return self::needs_pro();
		}

		return array(
			'name'      => self::plain_title( $body['name'] ?? '' ),
			'style'     => $style,
			'galleries' => $galleries,
			'section'   => $section,
		);
	}

	/**
	 * Whether this build refuses anything an Album Demo's section would insert.
	 *
	 * The section rides the same Insert as the album, so it answers to the same
	 * lock: this build inserts only what it could have made itself. Each gallery in
	 * it is judged by {@see self::refuses()}, exactly as the demo's own galleries are
	 * (its Visibility is already gone — {@see AlbumSection::harden()}). Any other
	 * block in this plugin's own namespace refuses too: this build registers only
	 * the gallery block, so another one can only have been made by a build that
	 * registers it, and would land as a block this editor cannot draw. Blocks of
	 * other plugins and core are hardening's business, not the tier's.
	 *
	 * The demo list's digest reports the album and its galleries, not the section,
	 * so a demo refused only for its section shows as insertable and is refused
	 * here, at the click — before anything is written.
	 *
	 * @param string $section Hardened section ('' for none).
	 * @return bool
	 */
	private static function section_refused( string $section ): bool {
		if ( self::premium_active() ) {
			return false;
		}

		foreach ( AlbumSection::blocks( $section ) as $block ) {
			if ( AlbumDefaults::BLOCK === $block['name'] ) {
				if ( self::refuses( $block['attrs'] ) ) {
					return true;
				}
				continue;
			}

			if ( 0 === strpos( $block['name'], self::OWN_NAMESPACE ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Refuse an Album Demo this build does not offer, before the provider is asked.
	 *
	 * The twin of {@see self::import()}'s gate, and here for the same reason: the
	 * library draws a premium demo as a locked card ({@see ./tier.js}), but the
	 * request is what has to be refused. Run before the outbound call, so a refused
	 * id never costs the provider a request or bumps its counter. A no-op in Pro.
	 *
	 * @param int $id Showcase post id on the provider.
	 * @return true|WP_Error
	 */
	private function offered_showcase( int $id ) {
		if ( self::premium_active() ) {
			return true;
		}

		$list = $this->showcases();
		if ( is_wp_error( $list ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_tier_unknown',
				__( 'That album demo could not be checked. Refresh the library and try again.', 'easy-lightbox-wp' ),
				array( 'status' => 409 )
			);
		}

		foreach ( (array) ( $list['showcases'] ?? array() ) as $row ) {
			if ( is_array( $row ) && (int) ( $row['ID'] ?? 0 ) === $id ) {
				return empty( $row['pro'] ) ? true : self::needs_pro();
			}
		}

		return new WP_Error(
			'shaped_gallery_patterns_not_offered',
			__( 'That album demo is not available in this version of ShapedGallery.', 'easy-lightbox-wp' ),
			array( 'status' => 403 )
		);
	}

	/**
	 * Whether this build cannot insert one block of an Album Demo at all.
	 *
	 * **Whether a demo is Pro is the serving site's call, not this method's.** Its
	 * author sets the album's "Pro album" switch, and the list's `pro` says what it
	 * is — exactly as a gallery pattern's `pro` decides that pattern. An album the
	 * author marked free is offered even when its galleries use Pro options this
	 * build draws its own way (Metro as Grid, a Pro gallery layout as Justified,
	 * {@see ProFeatures::clamp()}): the user gets the free version of the design, the
	 * stored values stay as authored, and Pro draws them in full the day it is
	 * active. Judging those here locked albums their author had marked free, with
	 * nothing on either side saying why.
	 *
	 * What is left is what no switch can make insertable: a setting this build
	 * refuses outright ({@see ProFeatures::denied_by()}: a password album) and a
	 * gallery layout no build knows. Its `items` are not judged
	 * ({@see self::as_album()}): an insert builds its own entries.
	 *
	 * @param array<string,mixed> $attrs Block attributes (an album's carries its provider).
	 * @return bool
	 */
	private static function refuses( array $attrs ): bool {
		if ( self::premium_active() ) {
			return false;
		}

		if ( 'album' === ProFeatures::scope_of( $attrs ) ) {
			$attrs = self::as_album( $attrs );
		}

		return '' !== ProFeatures::denied_by( $attrs ) || self::unknown_layout( $attrs );
	}

	/**
	 * An album's design as an insert would use it: cleaned, items gone, an album.
	 *
	 * @param array<string,mixed> $attrs Album attributes or a style.
	 * @return array<string,mixed>
	 */
	private static function as_album( array $attrs ): array {
		return array_merge( AlbumStyle::clean( $attrs ), array( 'provider' => GalleryMeta::ALBUM_PROVIDER ) );
	}

	/**
	 * Whether a gallery names a layout neither this build nor Pro's map knows.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 * @return bool
	 */
	private static function unknown_layout( array $attrs ): bool {
		if ( 'gallery' !== ProFeatures::scope_of( $attrs ) || ! isset( $attrs['layout'] ) ) {
			return false;
		}

		$pro = ProFeatures::feature( 'galleryProLayouts' );

		return ! in_array( (string) $attrs['layout'], self::supported_layouts(), true )
			&& ! in_array( (string) $attrs['layout'], is_array( $pro['locked'] ?? null ) ? $pro['locked'] : array(), true );
	}

	/**
	 * Whether this build refuses a demo, from its list row's `blocks` digest.
	 *
	 * The serving site reports what each demo's album and galleries are set to
	 * (album first, photos and secrets left out), so a demo this build cannot insert
	 * at all is locked before anyone clicks, on the same {@see self::refuses()} the
	 * insert runs. A demo only its author's `pro` flag locks is the flag's business.
	 * Presentation, so it fails OPEN: a provider that predates the digest sends
	 * none, and its demos are checked at the click.
	 *
	 * @param mixed $blocks Untrusted digest: a list of block attribute arrays.
	 * @return bool
	 */
	private static function digest_refused( $blocks ): bool {
		if ( ! is_array( $blocks ) ) {
			return false;
		}

		// An album and its galleries; nothing past what an insert would take is read.
		foreach ( array_slice( array_values( $blocks ), 0, self::MAX_ALBUM_GALLERIES + 1 ) as $attrs ) {
			if ( is_array( $attrs ) && self::refuses( $attrs ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * The refusal for an Album Demo only Pro can insert.
	 *
	 * @return WP_Error
	 */
	private static function needs_pro(): WP_Error {
		return new WP_Error(
			'shaped_gallery_patterns_pro_only',
			__( 'That album demo is available in ShapedGallery Pro.', 'easy-lightbox-wp' ),
			array( 'status' => 403 )
		);
	}

	/**
	 * Insert an Album Demo as this site's own album and galleries.
	 *
	 * `content` is the demo's section with a placement of the new album where the
	 * demo's album stood — what the editor inserts, so the page gets what the
	 * preview showed. '' when the demo sent no section: the editor then places the
	 * album alone. A section this build refuses never gets this far:
	 * {@see self::album_bundle()} refuses the whole demo first.
	 *
	 * @param int $id Showcase post id on the provider.
	 * @return array{album:int,galleries:int[],content:string}|WP_Error
	 */
	public function insert_album( int $id ) {
		$bundle = $this->album_bundle( $id );
		if ( is_wp_error( $bundle ) ) {
			return $bundle;
		}

		$made = $this->importer->import( $bundle, self::provider_base() . '#' . $id );
		if ( is_wp_error( $made ) ) {
			return $made;
		}

		$made['content'] = AlbumSection::place( (string) $bundle['section'], (int) $made['album'] );

		return $made;
	}

	/**
	 * A title from the serving site as plain text.
	 *
	 * The serving site sends titles as WordPress stores and filters them — "Nature
	 * &amp; Wildlife", "Free&#8217;s album" — and this site saves them as post titles
	 * its own screens print as text, where the entities would show. Decoded first,
	 * then sanitized, so a decoded tag is stripped like any other.
	 *
	 * @param mixed $value Title from the provider.
	 * @return string
	 */
	private static function plain_title( $value ): string {
		return sanitize_text_field( html_entity_decode( is_scalar( $value ) ? (string) $value : '', ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	}

	/**
	 * One plain gallery block, rebuilt from untrusted markup — or null.
	 *
	 * Only the first `shaped-gallery/gallery` block survives, re-serialized from its
	 * attributes alone, so any other block or HTML in the string is gone. An album
	 * block is refused (a bundle's galleries must be galleries). Removed from the
	 * attributes: `galleryId` and `ref` (they point at posts), and the Visibility
	 * settings — a demo gallery travels Public, and a Password mode would arrive with
	 * a password nobody here knows.
	 *
	 * **`uniqueId` is replaced, never kept and never left empty.** The demo's own
	 * would be shared by every site that imports it, and a gallery saved without one
	 * gets one minted by the editor the first time it is opened — an edit, so merely
	 * opening an imported gallery marks it changed and the page asks to leave unsaved
	 * work. A fresh {@see BlockId} is what the album itself already gets.
	 *
	 * **No item keeps its `id`** ({@see self::without_item_ids()}), as for a pattern.
	 *
	 * @param string $markup Gallery markup from the provider.
	 * @return string|null
	 */
	private static function harden_gallery_markup( string $markup ): ?string {
		foreach ( parse_blocks( $markup ) as $block ) {
			if ( AlbumDefaults::BLOCK !== ( $block['blockName'] ?? '' ) ) {
				continue;
			}

			$attrs = self::imported_gallery_attrs( $block );
			if ( null === $attrs ) {
				return null;
			}
			$attrs['uniqueId'] = BlockId::generate();

			return self::gallery_block( self::without_item_ids( $attrs ) );
		}

		return null;
	}

	/**
	 * A gallery's attributes with no item `id` left, and no item that is not an array.
	 *
	 * §4b: an item's `id` is the attachment id on the site that authored it, and the
	 * renderer re-reads a numeric one from THIS site's Media Library — a different
	 * photo of its own, or none. A non-numeric one is inert on both sides (the editor
	 * keys it by URL), so all of them go: one rule for every import.
	 *
	 * @param array<string,mixed> $attrs Gallery attributes.
	 * @return array<string,mixed>
	 */
	private static function without_item_ids( array $attrs ): array {
		if ( ! isset( $attrs['items'] ) || ! is_array( $attrs['items'] ) ) {
			return $attrs;
		}

		$items = array();
		foreach ( $attrs['items'] as $item ) {
			if ( is_array( $item ) ) {
				unset( $item['id'] );
				$items[] = $item;
			}
		}
		$attrs['items'] = $items;

		return $attrs;
	}

	/**
	 * A pattern's markup, reduced to the plain gallery blocks in it.
	 *
	 * Ready Patterns insert galleries, so a gallery block is all a pattern may bring,
	 * found at any depth (a provider may wrap one in a Group) and re-serialized from
	 * its attributes alone. Dropped: every other block — Custom HTML above all — and
	 * an album block, which would place this site's galleries by id. Each gallery's
	 * attributes lose what {@see self::imported_gallery_attrs()} strips for an Album
	 * Demo, plus what §4b says must never survive an import: `uniqueId` (the editor
	 * mints one, as `scrubBlocks()` has it do) and every item's `id` — the provider's
	 * attachment id, which this site's Media Library would resolve to a different
	 * photo of its own. The provider strips both already; the plugins update apart.
	 *
	 * @param string $markup Pattern markup from the provider.
	 * @return string|null Hardened markup, or null when no gallery is left.
	 */
	private static function harden_pattern_markup( string $markup ): ?string {
		$out = array();
		foreach ( self::gallery_blocks( parse_blocks( $markup ) ) as $block ) {
			$attrs = self::imported_gallery_attrs( $block );
			if ( null === $attrs ) {
				continue;
			}
			unset( $attrs['uniqueId'] );
			$out[] = self::gallery_block( self::without_item_ids( $attrs ) );
		}

		return $out ? implode( "\n\n", $out ) : null;
	}

	/**
	 * Every gallery block in a parsed tree, outermost first, in document order.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return array<int,array<string,mixed>>
	 */
	private static function gallery_blocks( array $blocks ): array {
		$found = array();
		foreach ( $blocks as $block ) {
			if ( AlbumDefaults::BLOCK === ( $block['blockName'] ?? '' ) ) {
				$found[] = $block;
				continue;
			}
			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$found = array_merge( $found, self::gallery_blocks( $block['innerBlocks'] ) );
			}
		}

		return $found;
	}

	/**
	 * An imported gallery block's attributes, with everything that names this site removed.
	 *
	 * `galleryId` and `ref` point at posts; the Visibility settings would arrive with
	 * a password nobody here knows (a demo gallery travels Public). An album block is
	 * refused: `null`.
	 *
	 * @param array<string,mixed> $block Parsed gallery block.
	 * @return array<string,mixed>|null
	 */
	private static function imported_gallery_attrs( array $block ): ?array {
		$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
		if ( GalleryMeta::KIND_ALBUM === GalleryMeta::kind_of( $attrs ) ) {
			return null;
		}

		unset( $attrs['galleryId'], $attrs['ref'] );
		if ( isset( $attrs['advanced'] ) && is_array( $attrs['advanced'] ) ) {
			unset( $attrs['advanced']['visibility'] );
		}

		return $attrs;
	}

	/**
	 * A gallery block's markup, from its attributes alone.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 * @return string
	 */
	private static function gallery_block( array $attrs ): string {
		return serialize_block(
			array(
				'blockName'    => AlbumDefaults::BLOCK,
				'attrs'        => $attrs,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}

	/**
	 * The site's favourited pattern ids.
	 *
	 * @return int[]
	 */
	public function favorites(): array {
		$stored = get_option( self::FAVOURITES_OPTION, array() );

		return $this->clean_ids( is_array( $stored ) ? $stored : array() );
	}

	/**
	 * Add or remove one favourite.
	 *
	 * @param int    $id     Pattern id.
	 * @param string $action `remove` to drop it, anything else to add it.
	 * @return int[] The stored list after the write.
	 */
	public function toggle_favorite( int $id, string $action = '' ): array {
		$list = $this->favorites();

		if ( $id < 1 ) {
			return $list;
		}

		if ( 'remove' === $action ) {
			$list = array_values( array_diff( $list, array( $id ) ) );
		} elseif ( ! in_array( $id, $list, true ) ) {
			$list[] = $id;
			$list   = array_slice( $list, -self::MAX_FAVOURITES );
		}

		update_option( self::FAVOURITES_OPTION, $list, false );

		return $list;
	}

	/**
	 * Drop the cached manifest and Album Demos list.
	 *
	 * Public API for the provider plugin: when it runs on this same site it calls
	 * this on publish, so the library here is never stale. Clear Gallery Cache
	 * reaches the same keys by their shared prefix instead.
	 *
	 * @return void
	 */
	public static function flush(): void {
		delete_transient( self::CACHE_KEY );
		delete_transient( self::LEGACY_CACHE_KEY );
		delete_transient( self::FAIL_KEY );
		delete_transient( self::SHOWCASE_CACHE_KEY );
		delete_transient( self::SHOWCASE_FAIL_KEY );
	}

	/**
	 * One catalogue row by id, or `null` when this build is not offering it.
	 *
	 * The manifest is the source rather than the provider: the serving site
	 * publishes ONE catalogue to both builds and has no idea which tier is
	 * calling, so its `pro` flag is the only tier fact in the system. The caller
	 * hands in a manifest it has already read, so a warm cache costs nothing and a
	 * cold one is a single fetch — the same one the editor made moments ago to
	 * draw the grid.
	 *
	 * Fails CLOSED, and that is the whole point: an id the catalogue never carried
	 * and an id {@see self::restrict()} dropped are both `null`, and the caller
	 * refuses on `null`. The alternative is that flushing one transient unlocks
	 * every premium pattern.
	 *
	 * @param array<string,mixed> $manifest Restricted manifest.
	 * @param int                 $id       Pattern id.
	 * @return array<string,mixed>|null The row, or null when it is not on offer.
	 */
	private function find_row( array $manifest, int $id ): ?array {
		if ( ! isset( $manifest['patterns'] ) || ! is_array( $manifest['patterns'] ) ) {
			return null;
		}

		foreach ( $manifest['patterns'] as $rows ) {
			if ( ! is_array( $rows ) ) {
				continue;
			}

			foreach ( $rows as $row ) {
				if ( is_array( $row ) && isset( $row['ID'] ) && $id === (int) $row['ID'] ) {
					return $row;
				}
			}
		}

		return null;
	}

	/**
	 * One request to the provider, decoded.
	 *
	 * `wp_safe_remote_*` (§13) — the URL is site-overridable, so it is exactly the
	 * kind of outbound call that must keep WordPress's SSRF guard. The response is
	 * read defensively: `json_decode()` of an HTML error page is `null`, and
	 * reading a key off that is a fatal on PHP 8.
	 *
	 * @param string              $method HTTP method.
	 * @param string              $path   Route path, leading slash.
	 * @param array<string,mixed> $body   Request body for POST.
	 * @return array<string,mixed>|WP_Error Decoded body.
	 */
	private function request( string $method, string $path, array $body = array() ) {
		$url  = self::provider_base() . $path;
		$args = array(
			'timeout' => self::TIMEOUT,
			'headers' => array( 'Accept' => 'application/json' ),
		);

		$response = 'POST' === $method
			? wp_safe_remote_post( $url, array_merge( $args, array( 'body' => $body ) ) )
			: wp_safe_remote_get( $url, $args );

		if ( is_wp_error( $response ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_unreachable',
				__( 'The pattern library could not be reached. Please try again.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		$code = (int) wp_remote_retrieve_response_code( $response );
		if ( $code < 200 || $code > 299 ) {
			return new WP_Error(
				'shaped_gallery_patterns_http_error',
				sprintf(
					/* translators: %d: HTTP status code. */
					__( 'The pattern library answered with an error (HTTP %d).', 'easy-lightbox-wp' ),
					$code
				),
				// `status` is what this site answers (always 502: the fault is
				// upstream); `http_status` is what the provider said, for a caller
				// that has to tell a missing route from a broken one.
				array(
					'status'      => 502,
					'http_status' => $code,
				)
			);
		}

		$decoded = json_decode( (string) wp_remote_retrieve_body( $response ), true );

		if ( ! is_array( $decoded ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_bad_response',
				__( 'The pattern library returned an unreadable response.', 'easy-lightbox-wp' ),
				array( 'status' => 502 )
			);
		}

		return $decoded;
	}

	/**
	 * Rebuild the remote manifest against a known shape.
	 *
	 * Everything here is written by a machine this site does not control and read
	 * by React that puts it in the DOM, so nothing is copied across: each field is
	 * cast or escaped, and an unknown key is dropped rather than forwarded. In
	 * particular `image` and `url` go through `esc_url_raw()`, which is what stops
	 * a `javascript:` value ever reaching an `<img src>` or the preview `<iframe>`.
	 *
	 * A layout slug is deliberately NOT judged here. This pass asks whether a row
	 * is safe to put in the DOM, and an unfamiliar slug is not dangerous — it
	 * simply groups under its own facet. Whether this build can RENDER it is a
	 * different question with a different answer, asked once, in
	 * {@see self::restrict()}.
	 *
	 * @param array<string,mixed> $raw Decoded provider response.
	 * @return array<string,mixed> Hardened manifest.
	 */
	private function harden( array $raw ): array {
		$meta = isset( $raw['meta_data'] ) && is_array( $raw['meta_data'] ) ? $raw['meta_data'] : array();

		$manifest = array(
			'meta_data' => array(
				'layouts'    => $this->harden_terms( $meta['layouts'] ?? array() ),
				'categories' => $this->harden_terms( $meta['categories'] ?? array() ),
			),
			'patterns'  => array(),
			'fetchedAt' => time(),
		);

		$groups = isset( $raw['patterns'] ) && is_array( $raw['patterns'] ) ? $raw['patterns'] : array();

		foreach ( $groups as $slug => $items ) {
			if ( ! is_array( $items ) ) {
				continue;
			}

			$key  = sanitize_key( (string) $slug );
			$rows = array();

			foreach ( $items as $item ) {
				if ( ! is_array( $item ) ) {
					continue;
				}

				$row = $this->harden_pattern( $item, $key );
				if ( null !== $row ) {
					$rows[] = $row;
				}
			}

			if ( '' !== $key && $rows ) {
				$manifest['patterns'][ $key ] = $rows;
			}
		}

		return $manifest;
	}

	/**
	 * Narrow the hardened catalogue to what THIS build can actually offer.
	 *
	 * A separate pass from {@see self::harden()} on purpose. Hardening is a
	 * security concern and answers "is this row safe to put in the DOM"; this is a
	 * product concern and answers "can this build insert it". They change for
	 * different reasons, and keeping them apart is what lets each be tested
	 * against its own adversary.
	 *
	 * Two rules, both of them consequences of the serving site publishing ONE
	 * catalogue to both builds:
	 *
	 * 1. **A FREE row on a layout this build cannot render is dropped.**
	 *    `GalleryOptions::LAYOUTS` is an allow-list that FORGIVES: an imported
	 *    `metro` pattern comes back through `GalleryOptions::enum()` as the
	 *    DEFAULT layout with every metro-only attribute discarded. It renders — as
	 *    something else — with no error anywhere, which is the worst outcome a demo
	 *    pattern can have, because nothing about the result looks broken enough to
	 *    report. Offering an insertable card for it is the defect.
	 * 2. **A premium row is kept, on any layout.** It is drawn as a locked teaser
	 *    with an upgrade link ({@see ./tier.js}) — the same treatment the layout
	 *    picker gives a Pro layout — and {@see self::import()} refuses its id, so
	 *    it can never reach rule 1's failure. That is also why a Pro-only layout
	 *    (Metro, Thumbnails, …) still shows up here: every row in it is premium.
	 *
	 * The facet lists are then rebuilt from the rows that SURVIVED. Filtering the
	 * grid and leaving the sidebar alone would ship a `Metro 6` chip whose only
	 * possible result is an empty grid, and a term with nothing behind it is worse
	 * than no term at all — the user reads an empty result as a broken library
	 * rather than as a filter that matched nothing. The serving site's own
	 * `ItemFilter` drops an empty category for exactly this reason.
	 *
	 * @param array<string,mixed> $manifest Hardened manifest.
	 * @return array<string,mixed> The catalogue this build may show.
	 */
	private function restrict( array $manifest ): array {
		$layouts = self::supported_layouts();
		$groups  = isset( $manifest['patterns'] ) && is_array( $manifest['patterns'] )
			? $manifest['patterns']
			: array();

		$kept           = array();
		$category_count = array();

		foreach ( $groups as $slug => $rows ) {
			if ( ! is_array( $rows ) ) {
				continue;
			}

			$renderable = in_array( (string) $slug, $layouts, true );
			$offerable  = array();

			foreach ( $rows as $row ) {
				if ( ! $renderable && empty( $row['pro'] ) ) {
					continue;
				}

				$offerable[] = $row;

				foreach ( (array) ( $row['category'] ?? array() ) as $term_id ) {
					$key                    = (string) $term_id;
					$category_count[ $key ] = ( $category_count[ $key ] ?? 0 ) + 1;
				}
			}

			if ( $offerable ) {
				$kept[ (string) $slug ] = $offerable;
			}
		}

		$meta = isset( $manifest['meta_data'] ) && is_array( $manifest['meta_data'] )
			? $manifest['meta_data']
			: array();

		$manifest['patterns']  = $kept;
		$manifest['meta_data'] = array(
			'layouts'    => $this->recount_terms( $meta['layouts'] ?? array(), array_map( 'count', $kept ) ),
			'categories' => $this->recount_terms( $meta['categories'] ?? array(), $category_count ),
		);

		return $manifest;
	}

	/**
	 * Re-count one facet list against the surviving rows, dropping the empty ones.
	 *
	 * The provider's `count` is `$term->count` — every published pattern in that
	 * term, across both tiers and all seven layouts. Carrying it through a filter
	 * unchanged is how a badge comes to promise six results and deliver two.
	 *
	 * @param mixed             $terms  Hardened term list.
	 * @param array<string,int> $counts Surviving row count, keyed by term value.
	 * @return array<int,array<string,mixed>>
	 */
	private function recount_terms( $terms, array $counts ): array {
		if ( ! is_array( $terms ) ) {
			return array();
		}

		$kept = array();

		foreach ( $terms as $term ) {
			$value = is_array( $term ) && isset( $term['value'] ) ? (string) $term['value'] : '';

			if ( '' === $value || empty( $counts[ $value ] ) ) {
				continue;
			}

			$term['count'] = (int) $counts[ $value ];
			$kept[]        = $term;
		}

		return $kept;
	}

	/**
	 * Harden one manifest term list (`meta_data.layouts` / `.categories`).
	 *
	 * `value` is a slug for layouts and a term id for categories, so it is kept as
	 * a STRING either way — the grid compares it against the pattern's own values
	 * with a string compare, and casting an id to int here would only move the
	 * coercion into JavaScript.
	 *
	 * @param mixed $terms Raw list.
	 * @return array<int,array<string,mixed>>
	 */
	private function harden_terms( $terms ): array {
		if ( ! is_array( $terms ) ) {
			return array();
		}

		$clean = array();

		foreach ( $terms as $term ) {
			if ( ! is_array( $term ) || ! isset( $term['value'] ) ) {
				continue;
			}

			$value = is_scalar( $term['value'] ) ? (string) $term['value'] : '';
			if ( '' === $value ) {
				continue;
			}

			$clean[] = array(
				'label' => sanitize_text_field( (string) ( $term['label'] ?? $value ) ),
				'value' => sanitize_text_field( $value ),
				'count' => isset( $term['count'] ) ? (int) $term['count'] : 0,
			);
		}

		return $clean;
	}

	/**
	 * Harden one pattern row.
	 *
	 * @param array<string,mixed> $item  Raw row.
	 * @param string              $group The group key it arrived under.
	 * @return array<string,mixed>|null Null when the row has no usable id.
	 */
	private function harden_pattern( array $item, string $group ): ?array {
		// Cast, never `absint()`: `absint( -3 )` is 3, which would turn a negative,
		// invalid id into a plausible positive one instead of dropping the row.
		$id = isset( $item['ID'] ) ? (int) $item['ID'] : 0;
		if ( $id < 1 ) {
			return null;
		}

		/*
		 * The row's position in the provider's drag order across the WHOLE
		 * catalogue. The grouped shape keeps each group in order but cannot say
		 * how groups interleave, so `list.js#curatedOrder` sorts the flattened
		 * list on this. Cast, not `absint()`, as the category ids are; anything
		 * unusable is 0, which an older provider omitting the key also gets and
		 * which sorts after every positioned row.
		 */
		$order = isset( $item['order'] ) && is_numeric( $item['order'] ) ? (int) $item['order'] : 0;

		return array(
			'ID'       => $id,
			'name'     => sanitize_text_field( (string) ( $item['name'] ?? '' ) ),
			'image'    => esc_url_raw( (string) ( $item['image'] ?? '' ) ),
			'url'      => esc_url_raw( (string) ( $item['url'] ?? '' ) ),
			'pro'      => ! empty( $item['pro'] ),
			'hit'      => isset( $item['hit'] ) ? max( 0, (int) $item['hit'] ) : 0,
			// The group key is authoritative: the row's own `layout` is the same
			// value, and disagreeing copies of one fact is how a facet count stops
			// matching the grid under it.
			'layout'   => $group,
			'category' => $this->harden_category_ids( $item['category'] ?? array() ),
			'order'    => max( 0, $order ),
		);
	}

	/**
	 * Rebuild the remote Album Demos list against a known shape.
	 *
	 * The same boundary as {@see self::harden()}, and stricter where it can be:
	 * `url` lands in the preview `<iframe src>` and `image` in an `<img src>`, so
	 * both are held to http(s) rather than to `esc_url_raw()`'s default protocol
	 * list. The list arrives in the serving site's drag order and keeps it.
	 *
	 * Album Layouts travel as the manifest's Layout Types do: the facet list
	 * through {@see self::harden_terms()}, each row's `layout` through
	 * `sanitize_key()` as a pattern's group key is, so the Album tab filters by
	 * layout exactly as the Gallery tab does. An older provider sends neither,
	 * and the tab draws no layout group.
	 *
	 * @param array<string,mixed> $raw Decoded provider response.
	 * @return array<string,mixed> `{ categories, layouts, showcases, fetchedAt }`.
	 */
	private function harden_showcases( array $raw ): array {
		$rows = array();

		if ( isset( $raw['showcases'] ) && is_array( $raw['showcases'] ) ) {
			foreach ( $raw['showcases'] as $item ) {
				if ( ! is_array( $item ) ) {
					continue;
				}

				$id = isset( $item['ID'] ) && is_numeric( $item['ID'] ) ? (int) $item['ID'] : 0;
				if ( $id < 1 ) {
					continue;
				}

				$tag = isset( $item['tag'] ) && is_string( $item['tag'] ) ? $item['tag'] : '';

				$rows[] = array(
					'ID'         => $id,
					'name'       => sanitize_text_field( (string) ( $item['name'] ?? '' ) ),
					'image'      => esc_url_raw( (string) ( $item['image'] ?? '' ), array( 'http', 'https' ) ),
					'url'        => esc_url_raw( (string) ( $item['url'] ?? '' ), array( 'http', 'https' ) ),
					// Locked: flagged by the serving site, or built with an option this
					// build refuses. `blocks` decides that one bit and is not kept.
					'pro'        => ! empty( $item['pro'] ) || self::digest_refused( $item['blocks'] ?? null ),
					// The slug becomes a CSS class: only a known one passes.
					'tag'        => in_array( $tag, self::SHOWCASE_TAGS, true ) ? $tag : '',
					'layout'     => isset( $item['layout'] ) && is_string( $item['layout'] ) ? sanitize_key( $item['layout'] ) : '',
					'category'   => $this->harden_category_ids( $item['category'] ?? array() ),
					// Whether "Use style" is offered. An older provider never sends
					// it, and its demos stay view-only.
					'insertable' => ! empty( $item['insertable'] ),
				);
			}
		}

		return array(
			'categories' => $this->harden_terms( $raw['categories'] ?? array() ),
			'layouts'    => $this->harden_terms( $raw['layouts'] ?? array() ),
			'showcases'  => $rows,
			'fetchedAt'  => time(),
		);
	}

	/**
	 * Harden a row's Category Type ids into de-duplicated numeric strings.
	 *
	 * Cast, never `absint()`. `absint( -3 )` is 3 and `absint( 'x' )` is 0, so
	 * that helper turns a nonsense value into a plausible term id instead of
	 * discarding it — and a bogus id here silently puts a row into a category
	 * facet it does not belong to. Anything that is not a positive integer is
	 * dropped. Strings, because the facet values they are compared with are.
	 *
	 * @param mixed $raw Raw id list.
	 * @return string[]
	 */
	private function harden_category_ids( $raw ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}

		$ids = array();

		foreach ( $raw as $term_id ) {
			if ( ! is_scalar( $term_id ) ) {
				continue;
			}
			$term_id = (int) $term_id;
			if ( $term_id > 0 ) {
				$ids[] = (string) $term_id;
			}
		}

		return array_values( array_unique( $ids ) );
	}

	/**
	 * Cast a raw list to a de-duplicated list of positive ints.
	 *
	 * `(int)`, not `absint()`, for the reason {@see self::harden_category_ids()} gives:
	 * `absint( -3 )` is 3, so a junk value written into the option by hand or by
	 * WP-CLI would come back as a real-looking pattern id rather than being
	 * discarded.
	 *
	 * @param array<int|string,mixed> $ids Raw ids.
	 * @return int[]
	 */
	private function clean_ids( array $ids ): array {
		$clean = array();

		foreach ( $ids as $id ) {
			if ( ! is_scalar( $id ) ) {
				continue;
			}
			$id = (int) $id;
			if ( $id > 0 ) {
				$clean[ $id ] = $id;
			}
		}

		return array_values( $clean );
	}
}
