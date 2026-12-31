<?php
/**
 * REST API: galleries, media and provider catalog.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Rest;

use ShapedPlugin\ShapedGallery\Admin\GalleryEditor;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumDefaults;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumStyle;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\BlockId;
use ShapedPlugin\ShapedGallery\Core\AlbumNaming;
use ShapedPlugin\ShapedGallery\Core\GalleryCache;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Core\GalleryTrash;
use ShapedPlugin\ShapedGallery\Core\PostType;
use ShapedPlugin\ShapedGallery\Core\ProFeatures;
use ShapedPlugin\ShapedGallery\Frontend\Frontend;
use ShapedPlugin\ShapedGallery\Frontend\GalleryPassword;
use ShapedPlugin\ShapedGallery\Frontend\GalleryVisibility;
use ShapedPlugin\ShapedGallery\Includes\Functions;
use ShapedPlugin\ShapedGallery\Modules\Albums;
use ShapedPlugin\ShapedGallery\Patterns\AlbumImport;
use ShapedPlugin\ShapedGallery\Providers\GalleriesProvider;
use ShapedPlugin\ShapedGallery\Providers\GalleryCover;
use ShapedPlugin\ShapedGallery\Providers\Provider_Registry;
use ShapedPlugin\ShapedGallery\Render\LayoutRenderer;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Registers the plugin's REST routes under `shaped-gallery/v1`.
 */
class GalleryController {

	const NAMESPACE = 'shaped-gallery/v1';

	/**
	 * Statuses the list screen and the album editor's pickers offer.
	 *
	 * @since 1.2.4
	 * @var string[]
	 */
	const PICKER_STATUSES = array( 'publish', 'draft' );

	/**
	 * Statuses an `include` lookup answers for: every one but auto-draft, so a
	 * trashed or private gallery is reported as such rather than mistaken for a
	 * deleted one (§26).
	 *
	 * @since 1.2.4
	 * @var string[]
	 */
	const INCLUDED_STATUSES = array( 'publish', 'draft', 'pending', 'future', 'private', 'trash' );

	/**
	 * Most posts one Empty Trash request deletes; the screen repeats while more remain.
	 *
	 * @var int
	 */
	const TRASH_BATCH = 50;

	/**
	 * Most refused ids one Empty Trash run carries between rounds. Past it the run
	 * ends and the screen reports what stayed; a Trash with that many posts the user
	 * may not delete is not one this button can empty.
	 *
	 * @var int
	 */
	const TRASH_SKIP_MAX = 1000;

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	/**
	 * Capability gate for all write/admin routes.
	 *
	 * @return bool
	 */
	public function can_manage(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * Permission gate for the album-writing routes (`POST /albums`,
	 * `POST /albums/{id}/galleries`).
	 *
	 * {@see self::can_manage()} plus the Albums module switch, so "off" is enforced
	 * on the server and not merely hidden in the dashboard. The module check runs
	 * first: whoever asks, off is off.
	 *
	 * @return bool|\WP_Error
	 */
	public function can_manage_albums() {
		if ( ! Albums::is_enabled() ) {
			return new \WP_Error(
				'shaped_gallery_albums_disabled',
				__( 'The Albums module is switched off.', 'easy-lightbox-wp' ),
				array( 'status' => 403 )
			);
		}

		return $this->can_manage();
	}

	/**
	 * Permission gate for the public, read-only pagination endpoint.
	 *
	 * Ajax Pagination serves already-published gallery content to frontend
	 * visitors (logged-out included), so — unlike every other route here, which
	 * exposes admin/write surface behind `can_manage()` — this one is intentionally
	 * public, exactly like core's read routes for published posts. Documented
	 * deviation from CLAUDE.md §9 (whose rule targets writes / admin data, not
	 * public reads).
	 *
	 * **Public here means "no capability required to ASK", not "no authorization".**
	 * That distinction is the whole lesson of this route: resolving the render
	 * context — a live server-owned transient, or a *published* gallery CPT — proves
	 * the context EXISTS and says nothing about whether the caller may see it, and
	 * for a while that was the only check there was. So the per-gallery gate moved
	 * to {@see resolve_render_context()}, which applies
	 * {@see \ShapedPlugin\ShapedGallery\Frontend\GalleryVisibility} — the same Private
	 * and Password gate the block's own render_callback applies — and reports a gated
	 * gallery as unresolved. `render_window()` asks again on its own account.
	 *
	 * What this method's `true` therefore delegates, and what still holds: the
	 * handler owns the window size, clamps the offset to the item count, and only
	 * ever emits escaped markup. Anything added here that is not a *public* read of
	 * an *unrestricted* gallery needs its own gate, not this one.
	 *
	 * @return bool
	 */
	public function can_read(): bool {
		return true;
	}

	/**
	 * Register routes.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/providers',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_providers' ),
				'permission_callback' => array( $this, 'can_manage' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/media',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_media' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					'provider' => array(
						'type'    => 'string',
						'default' => 'media_library',
					),
					'ids'      => array(
						'type'    => 'string',
						'default' => '',
					),
					'type'     => array(
						'type'              => 'string',
						'default'           => '',
						'enum'              => array( '', 'image', 'video' ),
						'sanitize_callback' => 'sanitize_key',
					),
					'month'    => array(
						'type'              => 'string',
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
						'validate_callback' => static function ( $value ) {
							return '' === $value || ( is_string( $value ) && (bool) preg_match( '/^\d{6}$/', $value ) );
						},
					),
					'search'   => array(
						'type'    => 'string',
						'default' => '',
					),
					'page'     => array(
						'type'    => 'integer',
						'default' => 1,
					),
					// Bounded, as core's own collections are: an unbounded value was a
					// way to ask the media query for the whole library in one request.
					'per_page' => array(
						'type'    => 'integer',
						'default' => 40,
						'minimum' => 1,
						'maximum' => 100,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/gallery-page',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_gallery_page' ),
				'permission_callback' => array( $this, 'can_read' ),
				'args'                => array(
					'ctx'       => array(
						'type'              => 'string',
						'default'           => '',
						'sanitize_callback' => static function ( $value ) {
							return preg_replace( '/[^a-f0-9]/', '', (string) $value );
						},
					),
					'galleryId' => array(
						'type'    => 'integer',
						'default' => 0,
					),
					'offset'    => array(
						'type'    => 'integer',
						'default' => 0,
					),
					'device'    => array(
						'type'              => 'string',
						'default'           => 'desktop',
						'enum'              => array( 'desktop', 'tablet', 'mobile' ),
						'sanitize_callback' => 'sanitize_key',
					),

					/*
					 * Random-order permutation seed, minted by the SSR render and echoed
					 * back so every window of one page load slices the same deck (see
					 * Render\ItemOrder). Safe to accept from the client: it only permutes
					 * the item set this gallery already exposes — it cannot add, remove or
					 * reveal an item, so the worst a forged value does is reorder a
					 * visitor's own view.
					 */
					'seed'      => array(
						'type'    => 'integer',
						'default' => 0,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/cache/purge',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'purge_gallery_cache' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					// The panel re-POSTs while `remaining` is true, so one click can
					// clear a cache far larger than a single request could survive.
					'max_rows' => array(
						'type'    => 'integer',
						'default' => 300,
						'minimum' => 1,
						'maximum' => 2000,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/galleries',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'list_galleries' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					'page'     => array(
						'type'    => 'integer',
						'default' => 1,
						'minimum' => 1,
					),
					'per_page' => array(
						'type'    => 'integer',
						'default' => 20,
						'minimum' => 1,
						'maximum' => 100,
					),
					'search'   => array(
						'type'              => 'string',
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'orderby'  => array(
						'type'              => 'string',
						'default'           => 'date',
						'enum'              => array( 'date', 'title' ),
						'sanitize_callback' => 'sanitize_key',
					),
					'order'    => array(
						'type'              => 'string',
						'default'           => 'desc',
						'enum'              => array( 'asc', 'desc' ),
						'sanitize_callback' => 'sanitize_key',
					),
					// Galleries, albums, or both (empty). A post saved before
					// albums existed has no kind row and counts as a gallery.
					'kind'     => array(
						'type'              => 'string',
						'default'           => '',
						'enum'              => array( '', GalleryMeta::KIND_GALLERY, GalleryMeta::KIND_ALBUM ),
						'sanitize_callback' => 'sanitize_key',
					),
					// `exclude`: leave out an Album Demo's sample galleries, in the
					// rows and every count. Replace with My Galleries lists only the
					// user's own — offering a sample there would put it straight
					// back in the album it is replacing.
					'samples'  => array(
						'type'              => 'string',
						'default'           => '',
						'enum'              => array( '', 'exclude' ),
						'sanitize_callback' => 'sanitize_key',
					),
					// Exactly these posts, in this order, in every status but
					// auto-draft — how the album editor learns what each of its
					// galleries is now, trashed ones included so it can say so.
					'include'  => array(
						'type'     => 'array',
						'default'  => array(),
						'items'    => array( 'type' => 'integer' ),
						'maxItems' => 100,
					),
					// `trash`: the Trash — trashed galleries and albums, both kinds
					// in one list ({@see self::list_trash()}).
					'status'   => array(
						'type'              => 'string',
						'default'           => '',
						'enum'              => array( '', 'trash' ),
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);

		// A new album of saved galleries (§26). Its markup is built here from ids
		// alone ({@see AlbumDefaults::content()}), so this is not a write route for
		// gallery content in §4's sense: nothing the browser sends reaches
		// `post_content` but validated integers.
		register_rest_route(
			self::NAMESPACE,
			'/albums',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'create_album' ),
				'permission_callback' => array( $this, 'can_manage_albums' ),
				'args'                => array(
					'title'     => array(
						'type'              => 'string',
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'galleries' => array(
						'type'     => 'array',
						'default'  => array(),
						'items'    => array( 'type' => 'integer' ),
						'maxItems' => 100,
					),
					// An album style (Ready Patterns → Album Demos → Use style): the new
					// album's design. Cleaned by AlbumStyle; absent means AlbumDefaults.
					'style'     => array(
						'type'    => 'object',
						'default' => array(),
					),
					// The post the editor named the album after (Add Galleries on a
					// page): the album then keeps up with that post's title
					// (AlbumNaming). 0, or a post the user cannot edit, ties it to none.
					'named_for' => array(
						'type'    => 'integer',
						'default' => 0,
					),
					// Whether the user typed the title into Add Galleries' Album
					// Details: the album then keeps it, never renamed after the page.
					'own_name'  => array(
						'type'    => 'boolean',
						'default' => false,
					),
				),
			)
		);

		// Add to Album, a Pro feature (`albumBulkAdd`). Registered, at Pro's path, so
		// the refusal is the SERVER's: the dashboard's locked button is presentation
		// only, and a request made without it gets the same 403.
		register_rest_route(
			self::NAMESPACE,
			'/albums/(?P<id>\d+)/galleries',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'add_to_album' ),
				'permission_callback' => array( $this, 'can_manage_albums' ),
			)
		);

		// Registered BEFORE the id route only for readability; `bulk` can never match
		// `(?P<id>\d+)`, so the order carries no meaning.
		register_rest_route(
			self::NAMESPACE,
			'/galleries/bulk',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'bulk_galleries' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					'action' => array(
						'type'              => 'string',
						'required'          => true,
						// `trash` and `restore` move between the list and the Trash;
						// `delete` is for good (the Trash's Delete Permanently).
						'enum'              => array( 'trash', 'restore', 'delete', 'duplicate' ),
						'sanitize_callback' => 'sanitize_key',
					),
					'ids'    => array(
						'type'     => 'array',
						'required' => true,
						'items'    => array( 'type' => 'integer' ),
					),
				),
			)
		);

		// Empty Trash. `trash` can never match `(?P<id>\d+)`, so the order of the two
		// routes carries no meaning.
		register_rest_route(
			self::NAMESPACE,
			'/galleries/trash',
			array(
				'methods'             => \WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'empty_trash' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					// What earlier rounds of this Empty Trash could not delete.
					'skip' => array(
						'type'     => 'array',
						'items'    => array( 'type' => 'integer' ),
						'default'  => array(),
						'maxItems' => self::TRASH_SKIP_MAX,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/galleries/(?P<id>\d+)',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_gallery' ),
					'permission_callback' => array( $this, 'can_manage' ),
				),
				array(
					'methods'             => \WP_REST_Server::DELETABLE,
					'callback'            => array( $this, 'delete_gallery' ),
					'permission_callback' => array( $this, 'can_manage' ),
					'args'                => array(
						// Skip the Trash, as core's own `force`.
						'force' => array(
							'type'    => 'boolean',
							'default' => false,
						),
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/galleries/(?P<id>\d+)/restore',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'restore_gallery' ),
				'permission_callback' => array( $this, 'can_manage' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/galleries/(?P<id>\d+)/duplicate',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'duplicate_gallery' ),
				'permission_callback' => array( $this, 'can_manage' ),
				'args'                => array(
					// An album copied for the page being edited (see duplicate_gallery()).
					// Cast, not absint()ed: a negative id is no post.
					'page' => array(
						'type'    => 'integer',
						'default' => 0,
					),
				),
			)
		);
	}

	/**
	 * GET /providers → the provider catalog for the Connect & Import rail.
	 *
	 * @return \WP_REST_Response
	 */
	public function get_providers(): \WP_REST_Response {
		return rest_ensure_response( Provider_Registry::catalog() );
	}

	/**
	 * GET /media → normalized MediaItem[] from a provider.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_media( \WP_REST_Request $request ) {
		$provider_id = sanitize_key( $request->get_param( 'provider' ) );
		$provider    = Provider_Registry::get( $provider_id );

		if ( ! $provider || ! $provider->is_available() ) {
			return new \WP_Error( 'shaped_gallery_provider_unavailable', __( 'Media provider is not available.', 'easy-lightbox-wp' ), array( 'status' => 400 ) );
		}

		$ids_raw = (string) $request->get_param( 'ids' );
		$type    = sanitize_key( (string) $request->get_param( 'type' ) );
		$month   = preg_replace( '/[^0-9]/', '', (string) $request->get_param( 'month' ) );
		$args    = array(
			'search'   => (string) $request->get_param( 'search' ),
			'page'     => (int) $request->get_param( 'page' ),
			'per_page' => (int) $request->get_param( 'per_page' ),
			'type'     => in_array( $type, array( 'image', 'video' ), true ) ? $type : '',
			'month'    => 6 === strlen( (string) $month ) ? $month : '',
		);
		if ( '' !== $ids_raw ) {
			$args['ids'] = array_filter( array_map( 'absint', explode( ',', $ids_raw ) ) );
		}

		return rest_ensure_response( $provider->fetch( $args ) );
	}

	/**
	 * GET /gallery-page → an Ajax-pagination window as an escaped HTML fragment.
	 *
	 * Public read (see {@see can_read()}). Resolves the render context server-side
	 * from a live transient (any block) or a published gallery CPT (fallback),
	 * verifies pagination is actually enabled, then delegates to the shared
	 * {@see LayoutRenderer::render_window()} — so the appended figures come from the
	 * exact same escaped render path as the SSR markup. The client supplies only a
	 * context reference, an offset (position into public content) and its device.
	 * The window size stays server-owned.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_gallery_page( \WP_REST_Request $request ) {
		$ctx        = (string) $request->get_param( 'ctx' );
		$gallery_id = absint( $request->get_param( 'galleryId' ) );
		$offset     = max( 0, (int) $request->get_param( 'offset' ) );
		$device     = sanitize_key( (string) $request->get_param( 'device' ) );
		if ( ! in_array( $device, array( 'desktop', 'tablet', 'mobile' ), true ) ) {
			$device = 'desktop';
		}

		$attributes = $this->resolve_render_context( $ctx, $gallery_id );
		if ( null === $attributes ) {
			return new \WP_Error(
				'shaped_gallery_context_expired',
				__( 'This gallery view is no longer available. Please reload the page.', 'easy-lightbox-wp' ),
				array( 'status' => 410 )
			);
		}

		// Only paginate a gallery that actually has pagination enabled.
		if ( ! GalleryOptions::ajax_active( GalleryOptions::normalize( $attributes ) ) ) {
			return new \WP_Error(
				'shaped_gallery_pagination_disabled',
				__( 'Pagination is not enabled for this gallery.', 'easy-lightbox-wp' ),
				array( 'status' => 400 )
			);
		}

		$renderer = new LayoutRenderer();
		$window   = $renderer->render_window(
			$attributes,
			$offset,
			$device,
			max( 0, (int) $request->get_param( 'seed' ) )
		);

		/**
		 * Filter the pagination response payload before it is sent.
		 *
		 * @since 1.0.0
		 *
		 * @param array<string,mixed> $response   { html, hasMore, next, total }.
		 * @param array<string,mixed> $attributes Server-owned block attributes.
		 * @param int                 $offset     Requested offset.
		 * @param string              $device     desktop|tablet|mobile.
		 */
		$response = (array) apply_filters(
			'shaped_gallery_ajax_response',
			array(
				'html'    => $window['html'],
				'hasMore' => $window['hasMore'],
				'next'    => $window['next'],
				'total'   => $window['total'],
			),
			$attributes,
			$offset,
			$device
		);

		return rest_ensure_response( $response );
	}

	/**
	 * POST /cache/purge → Clear Gallery Cache.
	 *
	 * POST rather than DELETE: this is an action on
	 * a derived cache, not the removal of an addressable resource. Idempotent, and an
	 * already-empty cache is a 200 — "there was nothing to delete" is a normal outcome,
	 * not a failure.
	 *
	 * Never a `WP_Error` for an empty result, and never partial-failure reporting: the
	 * invalidation half of {@see GalleryCache::flush()} always succeeds (one option
	 * write), so the only thing a batch can come up short on is row reclamation, which
	 * is what `remaining` is for.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public function purge_gallery_cache( \WP_REST_Request $request ): \WP_REST_Response {
		$result = GalleryCache::flush( (int) $request->get_param( 'max_rows' ) );

		return rest_ensure_response(
			array(
				'deleted'   => (int) $result['deleted'],
				'remaining' => (bool) $result['remaining'],
				'message'   => $this->flush_message( (int) $result['deleted'], (bool) $result['remaining'] ),
			)
		);
	}

	/**
	 * Human-readable outcome for a cache-flush batch.
	 *
	 * Built server-side so the panel needs no plural rules in JavaScript and every
	 * string stays translatable in one place.
	 *
	 * "Cleared" rather than "deleted N rows" on the final message, because the row count
	 * is an implementation detail a user cannot verify and 0 rows still means the cache
	 * was invalidated — the version bump does that whether or not anything was stored.
	 *
	 * @param int  $deleted   Transient rows removed.
	 * @param bool $remaining Whether more remain.
	 * @return string
	 */
	private function flush_message( int $deleted, bool $remaining ): string {
		if ( $remaining ) {
			return sprintf(
				/* translators: %s: number of cache entries cleared so far. */
				__( 'Cleared %s cache entries so far…', 'easy-lightbox-wp' ),
				number_format_i18n( $deleted )
			);
		}

		return __( 'Gallery cache cleared.', 'easy-lightbox-wp' );
	}

	/**
	 * Resolve the render context for a pagination request.
	 *
	 * Prefers the server-owned transient the renderer stashed at SSR (works for
	 * every block, including inline ones with no saved gallery); falls back to a
	 * published gallery CPT so saved galleries survive transient eviction. Never
	 * trusts client-supplied attributes.
	 *
	 * Resolving is only half the job, and the half that used to be missing is the
	 * important one: a context that resolves still has to be one this REQUEST may
	 * see. Neither branch below is an authorization check — the transient is a
	 * content hash and the CPT lookup only asks "is this a published gallery" — so
	 * both are followed by the visibility gate, which is the same gate
	 * {@see \ShapedPlugin\ShapedGallery\Blocks\BlockTypes\Gallery::render()} applies
	 * before it renders anything. Without it, `?galleryId=<n>` served the full
	 * contents of a private or password-protected gallery to an anonymous caller.
	 *
	 * A gated gallery is reported as unresolved rather than as forbidden, which is
	 * deliberate: the caller answers one 410 for "expired, missing, or not yours",
	 * so the response distinguishes none of them and the item total is never sent.
	 *
	 * @param string $ctx        Content-hash context key.
	 * @param int    $gallery_id Gallery CPT id (0 when absent).
	 * @return array<string,mixed>|null Block attributes, or null when unresolved
	 *                                  or not viewable by the current request.
	 */
	private function resolve_render_context( string $ctx, int $gallery_id ): ?array {
		$attributes = null;

		if ( '' !== $ctx ) {
			$cached = get_transient( GalleryCache::ctx_name( $ctx ) );
			if ( is_array( $cached ) && ! self::ctx_post_locked( $cached ) ) {
				$attributes = $cached;
			}
		}

		if ( null === $attributes && $gallery_id > 0 ) {
			$attributes = $this->attrs_from_gallery( $gallery_id );
		}

		if ( null === $attributes ) {
			return null;
		}

		if ( ! GalleryVisibility::is_viewable( GalleryOptions::normalize( $attributes ) ) ) {
			return null;
		}

		return $attributes;
	}

	/**
	 * Extract the gallery block's attributes from a published gallery CPT.
	 *
	 * @param int $gallery_id Gallery CPT id.
	 * @return array<string,mixed>|null Block attributes, or null when not found.
	 */
	private function attrs_from_gallery( int $gallery_id ): ?array {
		$post = get_post( $gallery_id );
		if ( ! $post || PostType::POST_TYPE !== $post->post_type || 'publish' !== $post->post_status ) {
			return null;
		}

		// A WordPress post password this request has not given is the same refusal
		// as a draft: published, but not this caller's to page through.
		if ( GalleryVisibility::post_locked( $post ) ) {
			return null;
		}

		// Same extraction the cached list meta uses — one parser, one definition of
		// "the gallery block in this post".
		return GalleryMeta::gallery_attributes( (string) $post->post_content );
	}

	/**
	 * Whether a cached render context belongs to a saved gallery this request may no
	 * longer be shown: its WordPress post password has not been given, or the post
	 * is no longer one {@see Frontend::is_viewable()} (trashed, or not published and
	 * not this caller's to edit).
	 *
	 * The context's hash is no secret worth relying on — it is printed into the
	 * page of anyone who could see the gallery, and a page cache keeps it after a
	 * password is added — so the lock is checked again here, as the block's own
	 * Password mode is by {@see GalleryVisibility::is_viewable()}. The same goes for
	 * visibility: the transient outlives the post's status for the whole cache TTL
	 * (24h by default), so a gallery made private or trashed after its page was
	 * cached would otherwise keep answering `?ctx=` with its full item list.
	 * The shortcode applies the same rule through {@see Frontend::is_viewable()}, so
	 * an editor still pages the private gallery they can see on a page.
	 *
	 * Only the post the context was rendered from may lock it, and `galleryId`
	 * alone does not prove which that was: an inline block can carry a stale one
	 * (a pattern, a pasted block), and a password on somebody else's post must not
	 * stop it paging. One of the post's own gallery blocks having the context's
	 * `uniqueId` does — a copy gets an id of its own. Every block, not only the
	 * first: a saved gallery can be given a second, and the shortcode renders all of
	 * them. ShapedGallery Pro's method.
	 *
	 * @since 1.2.4
	 *
	 * @param array<string,mixed> $attributes Cached (normalized) block attributes.
	 * @return bool
	 */
	private static function ctx_post_locked( array $attributes ): bool {
		$gallery_id = isset( $attributes['galleryId'] ) && is_numeric( $attributes['galleryId'] ) ? (int) $attributes['galleryId'] : 0;
		if ( $gallery_id <= 0 ) {
			return false;
		}

		$post = get_post( $gallery_id );
		if ( ! $post instanceof \WP_Post || PostType::POST_TYPE !== $post->post_type ) {
			return false;
		}

		// Withheld by the post password or by its status. A post that is gone entirely
		// cannot be asked who owned the context, which is why a permanent delete removes
		// that gallery's contexts instead ({@see GalleryCache::on_gallery_delete()}); only
		// one stored before that index existed is left to its own lifetime.
		if ( ! GalleryVisibility::post_locked( $post ) && Frontend::is_viewable( $post ) ) {
			return false;
		}

		// A context with no id to tell it apart stays locked: closed is the safe answer.
		$unique = sanitize_html_class( (string) ( $attributes['uniqueId'] ?? '' ) );

		return '' === $unique || in_array( $unique, GalleryMeta::unique_ids( (string) $post->post_content ), true );
	}

	/**
	 * GET /galleries → a paginated page of stored galleries for Galleries & Albums,
	 * or with `status=trash` its Trash ({@see self::list_trash()}).
	 *
	 * Returns an envelope rather than a bare array because the screen renders a
	 * pager: the client needs the total, and a header-only total forces every
	 * consumer to read `X-WP-Total` by hand.
	 *
	 * `totalAll` is the same count with the search term ignored. The screen needs
	 * both, and cannot derive one from the other: `total` decides the pager, while
	 * `totalAll` decides whether to draw the table at all or the first-run banner in
	 * its place. Answering that second question with `total` would replace the table
	 * with "create your first gallery" the moment a search matched nothing, which
	 * reads as data loss.
	 *
	 * With `samples=exclude` an Album Demo's sample galleries are left out of the
	 * rows and of every count alike ({@see self::list_meta_query()}), so the pill a
	 * picker draws never counts a gallery it does not list.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function list_galleries( \WP_REST_Request $request ): \WP_REST_Response {
		$include = self::positive_ids( $request->get_param( 'include' ) );
		if ( $include ) {
			return $this->list_included( $include );
		}

		$per_page = min( 100, max( 1, (int) $request->get_param( 'per_page' ) ) );
		$page     = max( 1, (int) $request->get_param( 'page' ) );
		$orderby  = sanitize_key( (string) $request->get_param( 'orderby' ) );
		$order    = sanitize_key( (string) $request->get_param( 'order' ) );
		$search   = sanitize_text_field( (string) $request->get_param( 'search' ) );
		$kind     = sanitize_key( (string) $request->get_param( 'kind' ) );
		$own      = 'exclude' === sanitize_key( (string) $request->get_param( 'samples' ) );
		$enabled  = Albums::is_enabled();
		if ( ! $enabled ) {
			// The Albums module is off: no album is listed and none is counted. The
			// Trash below still lists trashed albums — it is where they are restored
			// or deleted, and hiding them there would leave WordPress's purge as the
			// only way out.
			$kind = GalleryMeta::KIND_GALLERY;
		}

		if ( 'trash' === sanitize_key( (string) $request->get_param( 'status' ) ) ) {
			return $this->list_trash( $search, 'title' === $orderby, 'asc' === $order, $page, $per_page );
		}

		$args = array(
			'post_type'      => PostType::POST_TYPE,
			'post_status'    => self::PICKER_STATUSES,
			'posts_per_page' => $per_page,
			'paged'          => $page,
			'orderby'        => in_array( $orderby, array( 'date', 'title' ), true ) ? $orderby : 'date',
			'order'          => 'asc' === $order ? 'ASC' : 'DESC',
			's'              => $search,
			// The pager needs found_posts, so the COUNT query stays on.
			'no_found_rows'  => false,
		);

		$meta_query = self::list_meta_query( $kind, $own );
		if ( $meta_query ) {
			// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Indexed keys, on a post type of a few hundred rows at most.
			$args['meta_query'] = $meta_query;
		}

		$query = new \WP_Query( $args );

		return rest_ensure_response(
			array(
				'items'      => $this->gallery_items( $query->posts ),
				'total'      => (int) $query->found_posts,
				'totalAll'   => '' === $search
					? (int) $query->found_posts
					: $this->count_galleries( $kind, $own ),
				'totalPages' => (int) $query->max_num_pages,
				'page'       => $page,
				'perPage'    => $per_page,
				// Per-kind totals for the Galleries / Albums tabs, unfiltered by search,
				// and the Trash's, for its link.
				'kinds'      => array(
					GalleryMeta::KIND_GALLERY => $this->count_galleries( GalleryMeta::KIND_GALLERY, $own ),
					GalleryMeta::KIND_ALBUM   => $enabled ? $this->count_galleries( GalleryMeta::KIND_ALBUM, $own ) : 0,
					'trash'                   => GalleryTrash::count(),
				),
			)
		);
	}

	/**
	 * The Trash: trashed galleries and albums, both kinds in one list, most recently
	 * trashed first (or by title). ShapedGallery Pro's listing, less its page
	 * galleries and the usage it adds to each row.
	 *
	 * @param string $search   Search text.
	 * @param bool   $by_title Order by title rather than when trashed.
	 * @param bool   $asc      Ascending.
	 * @param int    $page     Page.
	 * @param int    $per_page Rows per page.
	 * @return \WP_REST_Response
	 */
	private function list_trash( string $search, bool $by_title, bool $asc, int $page, int $per_page ): \WP_REST_Response {
		$query = new \WP_Query(
			array(
				'post_type'      => PostType::POST_TYPE,
				'post_status'    => 'trash',
				'posts_per_page' => $per_page,
				'paged'          => $page,
				// Trashing touches `post_modified`, so "newest" is "most recently trashed".
				'orderby'        => $by_title ? 'title' : 'modified',
				'order'          => $asc ? 'ASC' : 'DESC',
				's'              => $search,
				'no_found_rows'  => false,
			)
		);

		$trash = GalleryTrash::count();

		return rest_ensure_response(
			array(
				'items'      => $this->gallery_items( $query->posts ),
				'total'      => (int) $query->found_posts,
				'totalAll'   => $trash,
				'totalPages' => (int) $query->max_num_pages,
				'page'       => $page,
				'perPage'    => $per_page,
				'kinds'      => array(
					GalleryMeta::KIND_GALLERY => $this->count_galleries( GalleryMeta::KIND_GALLERY ),
					GalleryMeta::KIND_ALBUM   => $this->count_galleries( GalleryMeta::KIND_ALBUM ),
					'trash'                   => $trash,
				),
			)
		);
	}

	/**
	 * The rows for exactly `$ids`, in that order — the album editor's view of its
	 * galleries. Every status but auto-draft, so a trashed or private gallery is
	 * reported as such rather than mistaken for a deleted one; an id with no row was
	 * deleted.
	 *
	 * @since 1.2.4
	 *
	 * @param int[] $ids Post ids.
	 * @return \WP_REST_Response
	 */
	private function list_included( array $ids ): \WP_REST_Response {
		$posts = get_posts(
			array(
				'post_type'      => PostType::POST_TYPE,
				'post__in'       => $ids,
				'post_status'    => self::INCLUDED_STATUSES,
				'posts_per_page' => count( $ids ),
				'orderby'        => 'post__in',
				'no_found_rows'  => true,
			)
		);

		$items = $this->gallery_items( $posts );

		return rest_ensure_response(
			array(
				'items'      => $items,
				'total'      => count( $items ),
				'totalAll'   => count( $items ),
				'totalPages' => 1,
				'page'       => 1,
				'perPage'    => count( $ids ),
			)
		);
	}

	/**
	 * The listing's meta query: one kind, and with `$own` no sample galleries.
	 *
	 * @since 1.2.4
	 *
	 * @param string $kind Kind filter ('' for both).
	 * @param bool   $own  Leave out an Album Demo's sample galleries.
	 * @return array<int|string,mixed> None when neither applies.
	 */
	private static function list_meta_query( string $kind, bool $own ): array {
		$clauses = array_values( array_filter( array( self::kind_query( $kind ), $own ? self::own_query() : array() ) ) );
		if ( count( $clauses ) > 1 ) {
			return array_merge( array( 'relation' => 'AND' ), $clauses );
		}

		return $clauses[0] ?? array();
	}

	/**
	 * The meta query for galleries an Album Demo did not bring.
	 *
	 * The same test as {@see AlbumImport::is_sample()} — no tag, or an empty one — so
	 * a gallery the album's sample notice counts is exactly one this leaves out.
	 *
	 * @since 1.2.4
	 *
	 * @return array<int|string,mixed>
	 */
	private static function own_query(): array {
		return array(
			'relation' => 'OR',
			array(
				'key'     => AlbumImport::SOURCE_META,
				'compare' => 'NOT EXISTS',
			),
			array(
				'key'   => AlbumImport::SOURCE_META,
				'value' => '',
			),
		);
	}

	/**
	 * The meta query for one kind, or none for "both".
	 *
	 * @since 1.2.4
	 *
	 * @param string $kind Kind filter.
	 * @return array<int|string,mixed>
	 */
	private static function kind_query( string $kind ): array {
		if ( GalleryMeta::KIND_ALBUM === $kind ) {
			return array(
				array(
					'key'   => GalleryMeta::KIND_KEY,
					'value' => GalleryMeta::KIND_ALBUM,
				),
			);
		}

		if ( GalleryMeta::KIND_GALLERY === $kind ) {
			return array(
				'relation' => 'OR',
				array(
					'key'     => GalleryMeta::KIND_KEY,
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'   => GalleryMeta::KIND_KEY,
					'value' => GalleryMeta::KIND_GALLERY,
				),
			);
		}

		return array();
	}

	/**
	 * Positive, unique ids in their given order.
	 *
	 * @since 1.2.4
	 *
	 * @param mixed $raw Candidate ids.
	 * @return int[]
	 */
	private static function positive_ids( $raw ): array {
		$ids = array();
		foreach ( is_array( $raw ) ? $raw : array() as $id ) {
			$id = is_numeric( $id ) ? (int) $id : 0;
			if ( $id > 0 && ! in_array( $id, $ids, true ) ) {
				$ids[] = $id;
			}
		}

		return $ids;
	}

	/**
	 * Every gallery on the site, in the two statuses the list screen shows.
	 *
	 * `wp_count_posts()` and not a second `WP_Query`: it is one cached `GROUP BY`
	 * over `post_status`, so the unfiltered count costs nothing next to the paged
	 * query that has already run — and only runs at all when a search is active
	 * (without one, `found_posts` is already this number).
	 *
	 * With a kind, or with `$own`, it is one `fields => ids` query over the meta rows
	 * instead, since `wp_count_posts()` cannot filter on meta.
	 *
	 * @param string $kind Kind filter ('' for both).
	 * @param bool   $own  Leave out an Album Demo's sample galleries.
	 * @return int
	 */
	private function count_galleries( string $kind = '', bool $own = false ): int {
		$meta_query = self::list_meta_query( $kind, $own );
		if ( ! $meta_query ) {
			$counts = wp_count_posts( PostType::POST_TYPE );
			$total  = 0;
			foreach ( self::PICKER_STATUSES as $status ) {
				$total += (int) ( $counts->$status ?? 0 );
			}

			return $total;
		}

		$query = new \WP_Query(
			array(
				'post_type'      => PostType::POST_TYPE,
				'post_status'    => self::PICKER_STATUSES,
				'posts_per_page' => 1,
				'fields'         => 'ids',
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- See list_galleries().
				'meta_query'     => $meta_query,
			)
		);

		return (int) $query->found_posts;
	}

	/**
	 * DELETE /galleries/{id} → move a gallery or album to the Trash, or with `force`
	 * delete it for good. Where the site has the Trash off, every delete is for good
	 * ({@see GalleryTrash::trash()}); `result` says which happened, so the screen
	 * never offers an Undo for a delete that has none.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function delete_gallery( \WP_REST_Request $request ) {
		$post = $this->deletable_post( (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $post ) ) {
			return $post;
		}

		$result = rest_sanitize_boolean( $request->get_param( 'force' ) ) ? GalleryTrash::delete( $post ) : GalleryTrash::trash( $post );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response(
			array(
				'id'      => (int) $post->ID,
				'result'  => $result,
				'deleted' => 'deleted' === $result,
			)
		);
	}

	/**
	 * POST /galleries/{id}/restore → take a gallery or album out of the Trash, back
	 * to the status it was trashed from ({@see GalleryTrash::restore_status()}).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function restore_gallery( \WP_REST_Request $request ) {
		$post = $this->deletable_post( (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $post ) ) {
			return $post;
		}

		$result = GalleryTrash::restore( $post );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$restored = get_post( $post->ID );

		return rest_ensure_response(
			array(
				'id'     => (int) $post->ID,
				'result' => $result,
				'item'   => $restored instanceof \WP_Post ? $this->gallery_item( $restored ) : null,
			)
		);
	}

	/**
	 * DELETE /galleries/trash → Empty Trash: delete every trashed gallery and album
	 * for good, in batches. The screen calls again while `remaining` is true, so a
	 * large Trash never has to fit in one request.
	 *
	 * Each call names what earlier ones could not delete (`skip`), so a batch is
	 * always posts not yet tried: a run gets past a wall of refusals instead of
	 * stopping at it, and the screen can say how many stayed.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function empty_trash( \WP_REST_Request $request ): \WP_REST_Response {
		$skip    = array_map( 'absint', (array) $request->get_param( 'skip' ) );
		$deleted = array();
		$failed  = array();

		foreach ( GalleryTrash::ids( self::TRASH_BATCH, $skip ) as $id ) {
			$post = $this->deletable_post( $id );
			if ( is_wp_error( $post ) || is_wp_error( GalleryTrash::delete( $post ) ) ) {
				$failed[] = $id;
				continue;
			}
			$deleted[] = $id;
		}

		return rest_ensure_response(
			array(
				'deleted'   => $deleted,
				'failed'    => $failed,
				// Only what could still go: a post that failed, now or in an earlier
				// round, stays in the Trash and is not tried again.
				'remaining' => GalleryTrash::count() > count( array_unique( array_merge( $skip, $failed ) ) ),
			)
		);
	}

	/**
	 * A gallery or album the current user may delete — and so trash or restore.
	 *
	 * @param int $id Post id.
	 * @return \WP_Post|\WP_Error
	 */
	private function deletable_post( int $id ) {
		$post = $this->gallery_post( $id );
		if ( is_wp_error( $post ) ) {
			return $post;
		}

		if ( ! current_user_can( 'delete_post', $post->ID ) ) {
			return new \WP_Error(
				'shaped_gallery_cannot_delete',
				__( 'You are not allowed to delete this gallery.', 'easy-lightbox-wp' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return $post;
	}

	/**
	 * POST /galleries/{id}/duplicate → copy a gallery, content and all.
	 *
	 * The copy keeps the source's status so its shortcode works immediately, and its
	 * cached meta is recomputed by {@see \ShapedPlugin\ShapedGallery\Core\GalleryMeta}
	 * from the copied content — nothing here duplicates that derivation.
	 *
	 * An optional `page` makes it an album's copy for that page — a placement's
	 * Make a Copy, so the page can change the album without changing every other
	 * page that shows it. The page becomes the copy's home, where its placement
	 * edits it ({@see \ShapedPlugin\ShapedGallery\Rest\AlbumHome}), and the copy
	 * keeps the source's name: visitors read an album's name in the link back to it,
	 * where "(Copy)" has no place. Only for an album, and only a page the user may
	 * edit ({@see AlbumNaming::page_for()}); otherwise `page` is ignored.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function duplicate_gallery( \WP_REST_Request $request ) {
		$post = $this->gallery_post( (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $post ) ) {
			return $post;
		}

		$page    = GalleryMeta::is_album( $post ) ? AlbumNaming::page_for( (int) $request->get_param( 'page' ) ) : 0;
		$copy_id = $this->duplicate( $post, $page > 0 );
		if ( is_wp_error( $copy_id ) ) {
			return $copy_id;
		}

		AlbumNaming::remember_home( (int) $copy_id, $page );

		$copy = get_post( $copy_id );

		return rest_ensure_response(
			array(
				'id'   => (int) $copy_id,
				'item' => $copy instanceof \WP_Post ? $this->gallery_item( $copy ) : null,
			)
		);
	}

	/**
	 * POST /galleries/bulk → apply one action to a set of galleries.
	 *
	 * Ids that are not galleries are reported in `failed` rather than aborting the
	 * batch, so one stale row in the browser cannot block the rest of the action.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function bulk_galleries( \WP_REST_Request $request ) {
		$action = sanitize_key( (string) $request->get_param( 'action' ) );
		$ids    = array_slice( array_unique( array_filter( array_map( 'absint', (array) $request->get_param( 'ids' ) ) ) ), 0, 100 );

		if ( ! $ids ) {
			return new \WP_Error(
				'shaped_gallery_no_ids',
				__( 'No galleries were selected.', 'easy-lightbox-wp' ),
				array( 'status' => 400 )
			);
		}

		$done   = array();
		$failed = array();

		$deleted = false;
		foreach ( $ids as $id ) {
			$post = 'duplicate' === $action ? $this->gallery_post( $id ) : $this->deletable_post( $id );
			if ( is_wp_error( $post ) ) {
				$failed[] = $id;
				continue;
			}

			switch ( $action ) {
				case 'duplicate':
					$result = $this->duplicate( $post );
					break;
				case 'trash':
					$result = GalleryTrash::trash( $post );
					break;
				case 'restore':
					$result = GalleryTrash::restore( $post );
					break;
				default:
					$result = GalleryTrash::delete( $post );
			}

			if ( is_wp_error( $result ) || ! $result ) {
				$failed[] = $id;
				continue;
			}

			// With the Trash off, a trash is a delete; say so, so no Undo is offered.
			$deleted = $deleted || 'deleted' === $result;
			$done[]  = $id;
		}

		return rest_ensure_response(
			array(
				'action'  => $action,
				'done'    => $done,
				'failed'  => $failed,
				'deleted' => $deleted,
			)
		);
	}

	/**
	 * GET /galleries/{id} → a single gallery with its serialized block content.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_gallery( \WP_REST_Request $request ) {
		$post = $this->gallery_post( (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $post ) ) {
			return $post;
		}

		return rest_ensure_response(
			array_merge(
				$this->gallery_item( $post ),
				array( 'content' => $post->post_content )
			)
		);
	}

	/**
	 * A gallery post by id, or a 404 WP_Error when the id is not one.
	 *
	 * Every route that takes an id goes through this — the id comes from the browser,
	 * and `wp_delete_post()` would happily delete a page.
	 *
	 * @param int $id Candidate post id.
	 * @return \WP_Post|\WP_Error
	 */
	private function gallery_post( int $id ) {
		$post = $id > 0 ? get_post( $id ) : null;

		if ( ! $post instanceof \WP_Post || PostType::POST_TYPE !== $post->post_type ) {
			return new \WP_Error(
				'shaped_gallery_not_found',
				__( 'Gallery not found.', 'easy-lightbox-wp' ),
				array( 'status' => 404 )
			);
		}

		return $post;
	}

	/**
	 * The Manage Galleries row shape for one gallery.
	 *
	 * The shortcode and the edit URL are built by their owners
	 * ({@see Frontend::shortcode_for()}, {@see GalleryEditor::edit_url()}) so this
	 * response cannot drift from what the editor sidebar shows.
	 *
	 * The album fields (§26) are ShapedGallery Pro's row, less `lockedBy` (Pro's page
	 * galleries): `kind`, the description albums show
	 * (`excerpt`), the picture that stands for the post on a card (`cover`, empty for
	 * an empty gallery) and whether visitors meet a password first (`protected`), so
	 * the album editor draws a cover the way the page will. A trashed row adds the
	 * Trash's own two ({@see self::trash_fields()}).
	 *
	 * @param \WP_Post                 $post  Gallery post.
	 * @param array<string,mixed>|null $cover Its resolved cover, when the caller
	 *                                        batched it ({@see self::gallery_items()}).
	 * @return array<string,mixed>
	 */
	private function gallery_item( \WP_Post $post, ?array $cover = null ): array {
		$layout = (string) get_post_meta( $post->ID, GalleryMeta::LAYOUT_KEY, true );
		$cover  = $cover ?? ( self::covers( array( $post ) )[ (int) $post->ID ] ?? array() );
		$album  = GalleryMeta::is_album( $post );

		return self::trash_fields( $post ) + array(
			'id'          => (int) $post->ID,
			'title'       => $post->post_title,
			'layout'      => $layout,
			'layoutLabel' => Functions::layout_label( $layout ),
			'count'       => (int) get_post_meta( $post->ID, GalleryMeta::COUNT_KEY, true ),
			'shortcode'   => Frontend::shortcode_for( (int) $post->ID ),
			'status'      => $post->post_status,
			'statusLabel' => self::status_label( $post->post_status ),
			'date'        => get_the_date( 'Y/m/d g:i a', $post ),
			// Sortable: Add Galleries orders its cards by it.
			'time'        => (int) get_post_time( 'U', true, $post ),
			'editUrl'     => GalleryEditor::edit_url( (int) $post->ID ),
			'kind'        => $album ? GalleryMeta::KIND_ALBUM : GalleryMeta::KIND_GALLERY,
			'excerpt'     => GalleriesProvider::description( $post ),
			'cover'       => self::cover_row( $cover ),
			'protected'   => ! $album && GalleryVisibility::has_password( $post ),
			// An Album Demo's gallery: the album editor offers to replace it.
			'sample'      => AlbumImport::is_sample( (int) $post->ID ),
		);
	}

	/**
	 * What the Trash shows of a trashed row: when it was trashed, and how many days
	 * are left before WordPress deletes it for good. Nothing for any other row.
	 *
	 * @param \WP_Post $post Gallery post.
	 * @return array{trashedDate?:string,purgeDays?:int}
	 */
	private static function trash_fields( \WP_Post $post ): array {
		if ( 'trash' !== $post->post_status ) {
			return array();
		}

		$at = GalleryTrash::trashed_at( (int) $post->ID );
		if ( $at <= 0 ) {
			return array();
		}

		return array(
			'trashedDate' => wp_date( 'Y/m/d g:i a', $at ),
			// Whole days, rounded up: "1 day" until the purge, never "0 days" before it.
			'purgeDays'   => max( 0, (int) ceil( ( $at + GalleryTrash::days() * DAY_IN_SECONDS - time() ) / DAY_IN_SECONDS ) ),
		);
	}

	/**
	 * A resolved cover in the row shape: `url` is the small image cards and lists
	 * use; `large` is what the album canvas draws across a column — the size the
	 * album's covers are served at on the page (GalleriesProvider's default Image
	 * Resolution).
	 *
	 * @since 1.2.4
	 *
	 * @param array<string,mixed> $cover Resolved cover, empty for none.
	 * @return array{url:string,large:string,width:int,height:int}
	 */
	private static function cover_row( array $cover ): array {
		return array(
			'url'    => (string) ( $cover['thumb'] ?? $cover['url'] ?? '' ),
			'large'  => (string) ( $cover['url'] ?? $cover['thumb'] ?? '' ),
			'width'  => (int) ( $cover['width'] ?? 0 ),
			'height' => (int) ( $cover['height'] ?? 0 ),
		);
	}

	/**
	 * Rows for several posts, their covers resolved in one batch.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_Post[] $posts Gallery posts.
	 * @return array<int,array<string,mixed>>
	 */
	private function gallery_items( array $posts ): array {
		$covers = self::covers( $posts );

		$items = array();
		foreach ( $posts as $post ) {
			$items[] = $this->gallery_item( $post, $covers[ (int) $post->ID ] ?? array() );
		}

		return $items;
	}

	/**
	 * Card covers for gallery posts (an album's own card shows its first gallery's
	 * cover), each the gallery's first item at the medium size.
	 *
	 * In this build an album's own `coverImage` for that first gallery is not read:
	 * custom covers are a Pro feature (`albumCoverImage`), and the page draws the
	 * gallery's first photo in its place ({@see ProFeatures::clamp()}), so the card
	 * does too.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_Post[] $posts Gallery posts.
	 * @return array<int,array<string,mixed>>
	 */
	private static function covers( array $posts ): array {
		$galleries = array();
		$albums    = array();
		foreach ( $posts as $post ) {
			$attrs = GalleryMeta::gallery_attributes( (string) $post->post_content );
			if ( GalleryMeta::KIND_ALBUM === GalleryMeta::kind_of( $attrs ) ) {
				$first = GalleryCover::first_item( $attrs );
				if ( $first && is_numeric( $first['id'] ?? null ) ) {
					$albums[ (int) $post->ID ] = (int) $first['id'];
				}
				continue;
			}
			$galleries[ (int) $post->ID ] = array( 'attrs' => $attrs );
		}

		// An album's card borrows its first gallery's cover. Keyed by the ALBUM, since
		// two albums can open with the same gallery.
		foreach ( $albums as $album_id => $gallery_id ) {
			$gallery = get_post( $gallery_id );
			if ( $gallery instanceof \WP_Post && PostType::POST_TYPE === $gallery->post_type ) {
				$galleries[ 'album-' . $album_id ] = array(
					'attrs' => GalleryMeta::gallery_attributes( (string) $gallery->post_content ),
				);
			}
		}

		// `large`, the album's default Image Resolution: the cover's `url` is then the
		// picture the page draws and its `thumb` (always `medium`) the card image.
		$resolved = GalleryCover::resolve( $galleries, 'large' );

		$covers = array();
		foreach ( $posts as $post ) {
			$id    = (int) $post->ID;
			$key   = isset( $albums[ $id ] ) ? 'album-' . $id : $id;
			$cover = $resolved[ $key ] ?? null;
			if ( $cover ) {
				$covers[ $id ] = $cover;
			}
		}

		return $covers;
	}

	/**
	 * POST /albums → a new album of saved galleries, in the order given.
	 *
	 * The album is built here, from the one statement of an album's starting
	 * attributes ({@see AlbumDefaults}), so the dashboard's Create Album and the
	 * editor's Add Galleries make the same album — in this build and in Pro. Every
	 * id must be a gallery that exists and is not trashed or itself an album; one
	 * that is not fails the whole request — an album silently missing a gallery the
	 * user picked reads as a bug.
	 *
	 * @since 1.2.4
	 *
	 * An optional `style` is an album design taken from an Album Demo ("Use style");
	 * it is laid over those defaults by {@see AlbumStyle}, which drops anything that
	 * names a post, so a style can change how the album looks but never what it holds.
	 *
	 * An optional `named_for` is the page the editor named the album after; the
	 * album remembers it, and follows that page's title from then on
	 * ({@see AlbumNaming}) — so one made before the page had a title stops being
	 * "Untitled Album" once it gets one. With `own_name` the title is one the user
	 * typed, which the page never renames: it is only the album's home.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create_album( \WP_REST_Request $request ) {
		$ids     = self::positive_ids( $request->get_param( 'galleries' ) );
		$invalid = self::invalid_galleries( $ids );
		if ( is_wp_error( $invalid ) ) {
			return $invalid;
		}

		$title  = sanitize_text_field( (string) $request->get_param( 'title' ) );
		$style  = AlbumStyle::clean( $request->get_param( 'style' ) );
		$result = wp_insert_post(
			// Slashed because wp_insert_post() unslashes: the block's JSON carries
			// escaped quotes a second unslash would corrupt.
			wp_slash(
				array(
					'post_type'    => PostType::POST_TYPE,
					'post_status'  => 'publish',
					'post_title'   => '' !== $title ? $title : __( 'Untitled Album', 'easy-lightbox-wp' ),
					'post_content' => $style ? AlbumStyle::content( $style, $ids ) : AlbumDefaults::content( $ids ),
				)
			),
			true
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$saved = get_post( (int) $result );

		// The title as stored, not as sent: a later save compares the two.
		$page = AlbumNaming::page_for( (int) $request->get_param( 'named_for' ) );
		if ( $page > 0 && $saved instanceof \WP_Post ) {
			AlbumNaming::settle_new( (int) $result, $page, (string) $saved->post_title, (bool) $request->get_param( 'own_name' ) );
		}

		return rest_ensure_response(
			array(
				'id'        => (int) $result,
				'shortcode' => Frontend::shortcode_for( (int) $result ),
				'item'      => $saved instanceof \WP_Post ? $this->gallery_item( $saved ) : null,
			)
		);
	}

	/**
	 * POST /albums/{id}/galleries → refused: adding galleries to an existing album
	 * from the dashboard is ShapedGallery Pro's Add to Album (`albumBulkAdd`).
	 *
	 * The capability map answers ({@see ProFeatures::guard()}), so the refusal is the
	 * same 403 whatever sent the request. With Pro active this build does not boot
	 * (§1b) and Pro's own route answers at this path; the second branch is the map
	 * saying the feature is free, which no map this build ships can say.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_Error
	 */
	public function add_to_album( \WP_REST_Request $request ): \WP_Error {
		unset( $request );

		$allowed = ProFeatures::guard( 'albumBulkAdd' );
		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		return new \WP_Error(
			'rest_no_route',
			__( 'Adding galleries to an existing album is not available in this version.', 'easy-lightbox-wp' ),
			array( 'status' => 404 )
		);
	}

	/**
	 * Fail when any id is not a saved gallery an album can hold.
	 *
	 * One that is not fails the whole request — an album silently missing a gallery
	 * the user picked reads as a bug.
	 *
	 * @since 1.2.4
	 *
	 * @param int[] $ids Gallery post ids.
	 * @return true|\WP_Error
	 */
	private static function invalid_galleries( array $ids ) {
		$invalid = array();
		foreach ( $ids as $id ) {
			$post = get_post( $id );
			if ( ! $post instanceof \WP_Post || PostType::POST_TYPE !== $post->post_type || 'trash' === $post->post_status || GalleryMeta::is_album( $post ) ) {
				$invalid[] = $id;
			}
		}

		if ( ! $invalid ) {
			return true;
		}

		return new \WP_Error(
			'shaped_gallery_album_invalid_gallery',
			__( 'An album can only hold saved galleries that exist.', 'easy-lightbox-wp' ),
			array(
				'status' => 400,
				'ids'    => $invalid,
			)
		);
	}

	/**
	 * Human-readable post status.
	 *
	 * @param string $status Post status.
	 * @return string
	 */
	private static function status_label( string $status ): string {
		$object = get_post_status_object( $status );

		return $object && isset( $object->label ) ? (string) $object->label : $status;
	}

	/**
	 * Copy a gallery post.
	 *
	 * @param \WP_Post $post       Source gallery.
	 * @param bool     $keep_title Keep the source's title rather than add "(Copy)"
	 *                             (an album copied for a page, which visitors read).
	 * @return int|\WP_Error New post id.
	 */
	private function duplicate( \WP_Post $post, bool $keep_title = false ) {
		$title = '' !== $post->post_title ? $post->post_title : __( 'Untitled Gallery', 'easy-lightbox-wp' );

		// A copy is its own gallery: a fresh block id, so it has its own scoped
		// stylesheet and its own password verifier — the same password, and a new
		// one set on either no longer changes the other.
		$renewed = BlockId::renew( (string) $post->post_content );

		// Slashed for the same reason create_album() slashes: wp_insert_post() unslashes
		// whatever it is given, and the stored content is already unslashed — so an
		// escaped quote in a block attribute (`"`) would otherwise lose its
		// backslash and come back as the text `u0022`.
		$copy = wp_insert_post(
			wp_slash(
				array(
					'post_type'     => PostType::POST_TYPE,
					// The copy keeps the source's status so its shortcode renders straight
					// away — a duplicate that silently shows nothing reads as a bug.
					'post_status'   => in_array( $post->post_status, array( 'publish', 'draft' ), true ) ? $post->post_status : 'draft',
					'post_title'    => $keep_title ? $title : sprintf(
						/* translators: %s: source gallery title. */
						__( '%s (Copy)', 'easy-lightbox-wp' ),
						$title
					),
					'post_content'  => $renewed['content'],
					// The description travels with the copy, as the content does.
					'post_excerpt'  => $post->post_excerpt,
					// So does a WordPress post password: keeping the source's status
					// without it would publish a copy of a protected gallery to anyone
					// with its shortcode, or its id on the public /gallery-page route.
					// Pro's Duplicate does not carry it yet; this is the one departure.
					'post_password' => $post->post_password,
				)
			),
			true
		);

		if ( ! is_wp_error( $copy ) ) {
			foreach ( $renewed['ids'] as $from => $to ) {
				GalleryPassword::carry_password( (string) $from, $to );
			}
		}

		return $copy;
	}
}
