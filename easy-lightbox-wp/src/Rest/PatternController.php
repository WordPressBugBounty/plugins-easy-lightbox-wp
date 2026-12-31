<?php
/**
 * REST transport for the Ready Patterns library.
 *
 * Thin by design: every decision lives in
 * {@see \ShapedPlugin\ShapedGallery\Patterns\PatternLibrary}, and these handlers
 * only unwrap parameters and wrap answers — a handler that ends in a response
 * object is awkward to drive from a test, so nothing worth testing is allowed
 * to live in one.
 *
 * A separate controller rather than eight more routes on
 * {@see GalleryController} for the reason that class's own doc-block gives for
 * the licence routes: one controller per subsystem, sharing only the namespace.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Rest;

use ShapedPlugin\ShapedGallery\Core\AlbumNaming;
use ShapedPlugin\ShapedGallery\Modules\Albums;
use ShapedPlugin\ShapedGallery\Patterns\PatternLibrary;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'WPINC' ) ) {
	die; }

/**
 * Registers the Ready Patterns routes under `shaped-gallery/v1`.
 */
class PatternController {

	/**
	 * The shared REST namespace.
	 *
	 * @var string
	 */
	public const NAMESPACE = GalleryController::NAMESPACE;

	/**
	 * The library.
	 *
	 * @var PatternLibrary
	 */
	private PatternLibrary $library;

	/**
	 * Constructor.
	 *
	 * @param PatternLibrary|null $library Injected for tests; defaults to a new one.
	 */
	public function __construct( ?PatternLibrary $library = null ) {
		$this->library = $library ?? new PatternLibrary();
	}

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	/**
	 * Permission gate for every route here.
	 *
	 * `edit_posts`, NOT the plugin's usual `manage_options` (§2). These routes back
	 * a control inside the post editor, so the capability that has to be true is
	 * "may author content" — gating on `manage_options` would hand an Editor a
	 * button that 403s, which is worse than not drawing it. Nothing here reads or
	 * writes site configuration; the heaviest thing it does is one outbound GET to
	 * a URL an administrator chose.
	 *
	 * The module switch is folded in so "off" is enforced on the server and not
	 * merely hidden in the editor (§6.9).
	 *
	 * @return bool|WP_Error
	 */
	public function can_use() {
		if ( ! PatternLibrary::is_enabled() ) {
			return new WP_Error(
				'shaped_gallery_patterns_disabled',
				__( 'The Ready Patterns module is switched off.', 'easy-lightbox-wp' ),
				array( 'status' => 403 )
			);
		}

		if ( ! current_user_can( 'edit_posts' ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_forbidden',
				__( 'You are not allowed to browse the pattern library.', 'easy-lightbox-wp' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Permission gate for the Album Demo routes (`/patterns/showcases*`).
	 *
	 * Everything {@see self::can_use()} asks, plus the Albums module: an Album Demo
	 * is an album, so with albums switched off there is nothing for one to become —
	 * the library hides its Album tab, and these routes refuse rather than fetch a
	 * list nobody can use. Gallery patterns are unaffected.
	 *
	 * @return bool|WP_Error
	 */
	public function can_use_showcases() {
		$allowed = $this->can_use();
		if ( true !== $allowed ) {
			return $allowed;
		}

		if ( ! Albums::is_enabled() ) {
			return new WP_Error(
				'shaped_gallery_albums_disabled',
				__( 'The Albums module is switched off.', 'easy-lightbox-wp' ),
				array( 'status' => 403 )
			);
		}

		return true;
	}

	/**
	 * Permission gate for inserting an Album Demo.
	 *
	 * Everything {@see self::can_use_showcases()} asks, plus `manage_options`: the insert
	 * creates saved galleries and an album, which `POST /galleries` and
	 * `POST /albums` allow administrators only. An author who may not gets the
	 * demo's style instead (the editor reads `canImportAlbums`).
	 *
	 * @return bool|WP_Error
	 */
	public function can_import() {
		$allowed = $this->can_use_showcases();
		if ( true !== $allowed ) {
			return $allowed;
		}

		if ( ! current_user_can( 'manage_options' ) ) {
			return new WP_Error(
				'shaped_gallery_patterns_import_forbidden',
				__( 'Only administrators can add an album and its galleries to this site.', 'easy-lightbox-wp' ),
				array( 'status' => rest_authorization_required_code() )
			);
		}

		return true;
	}

	/**
	 * Register the routes.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		$permission = array( $this, 'can_use' );

		register_rest_route(
			self::NAMESPACE,
			'/patterns',
			array(
				'methods'             => 'GET',
				'callback'            => array( $this, 'get_patterns' ),
				'permission_callback' => $permission,
				'args'                => array(
					'refresh' => array(
						'type'              => 'boolean',
						'default'           => false,
						'sanitize_callback' => 'rest_sanitize_boolean',
					),
				),
			)
		);

		/*
		 * POST, not GET with `refresh=1`: it performs outbound work and rewrites a
		 * stored value, which is the same reasoning `/license/check` and
		 * `/watermark/purge` are POSTs for (§9). The GET route's `refresh` arg stays
		 * for a client that would rather do it in one call.
		 */
		register_rest_route(
			self::NAMESPACE,
			'/patterns/refresh',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'refresh_patterns' ),
				'permission_callback' => $permission,
			)
		);

		/*
		 * Album Demos: demo pages whose galleries stay on the provider, so a list, its
		 * refresh, and the album's STYLE ("Use style") — never its galleries. Under
		 * `/patterns/` because they come from the same provider, behind the same
		 * module switch and capability.
		 */
		register_rest_route(
			self::NAMESPACE,
			'/patterns/showcases',
			array(
				'methods'             => 'GET',
				'callback'            => array( $this, 'get_showcases' ),
				'permission_callback' => array( $this, 'can_use_showcases' ),
				'args'                => array(
					'refresh' => array(
						'type'              => 'boolean',
						'default'           => false,
						'sanitize_callback' => 'rest_sanitize_boolean',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/patterns/showcases/refresh',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'refresh_showcases' ),
				'permission_callback' => array( $this, 'can_use_showcases' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/patterns/showcases/style',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'showcase_style' ),
				'permission_callback' => array( $this, 'can_use_showcases' ),
				'args'                => array(
					'id' => array(
						'type'              => 'integer',
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/patterns/showcases/insert',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'insert_showcase' ),
				'permission_callback' => array( $this, 'can_import' ),
				'args'                => array(
					'id'   => array(
						'type'              => 'integer',
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
					// The post being edited: the album's home (AlbumNaming::page_for()
					// checks it). Cast, not absint()ed — a negative id is no post.
					'page' => array(
						'type'    => 'integer',
						'default' => 0,
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/patterns/import',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'import_pattern' ),
				'permission_callback' => $permission,
				'args'                => array(
					'id' => array(
						'type'              => 'integer',
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/patterns/favorites',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_favorites' ),
					'permission_callback' => $permission,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'toggle_favorite' ),
					'permission_callback' => $permission,
					'args'                => array(
						'id'     => array(
							'type'              => 'integer',
							'required'          => true,
							'sanitize_callback' => 'absint',
						),
						'action' => array(
							'type'              => 'string',
							'default'           => 'add',
							'enum'              => array( 'add', 'remove' ),
							'sanitize_callback' => 'sanitize_key',
						),
					),
				),
			)
		);
	}

	/**
	 * GET /patterns.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_patterns( WP_REST_Request $request ) {
		$refresh  = (bool) $request->get_param( 'refresh' ) && $this->library->refresh_due( PatternLibrary::CACHE_KEY );
		$manifest = $this->library->manifest( $refresh );

		return is_wp_error( $manifest ) ? $manifest : rest_ensure_response( $manifest );
	}

	/**
	 * POST /patterns/refresh.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function refresh_patterns() {
		$manifest = $this->library->manifest( $this->library->refresh_due( PatternLibrary::CACHE_KEY ) );

		return is_wp_error( $manifest ) ? $manifest : rest_ensure_response( $manifest );
	}

	/**
	 * GET /patterns/showcases.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_showcases( WP_REST_Request $request ) {
		$refresh = (bool) $request->get_param( 'refresh' ) && $this->library->refresh_due( PatternLibrary::SHOWCASE_CACHE_KEY );
		$list    = $this->library->showcases( $refresh );

		return is_wp_error( $list ) ? $list : rest_ensure_response( $list );
	}

	/**
	 * POST /patterns/showcases/refresh.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function refresh_showcases() {
		$list = $this->library->showcases( $this->library->refresh_due( PatternLibrary::SHOWCASE_CACHE_KEY ) );

		return is_wp_error( $list ) ? $list : rest_ensure_response( $list );
	}

	/**
	 * POST /patterns/showcases/style.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function showcase_style( WP_REST_Request $request ) {
		$style = $this->library->album_style( (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $style ) ) {
			return $style;
		}

		return rest_ensure_response(
			array(
				'success'    => true,
				'attributes' => $style,
			)
		);
	}

	/**
	 * POST /patterns/showcases/insert.
	 *
	 * `content` is the demo's section with the new album placed in it, returned
	 * unescaped for the editor to parse, as a pattern's markup is
	 * ({@see self::import_pattern()}); '' means the album alone. The optional
	 * `page` (the post being edited) becomes the album's home, the one page whose
	 * placement edits it in place ({@see AlbumHome}).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function insert_showcase( WP_REST_Request $request ) {
		$made = $this->library->insert_album( (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $made ) ) {
			return $made;
		}

		// The page it is inserted on is the album's home, where its placement edits
		// it; it keeps the demo's name rather than taking the page's.
		AlbumNaming::remember_home( (int) $made['album'], AlbumNaming::page_for( (int) $request->get_param( 'page' ) ) );

		return rest_ensure_response(
			array(
				'success'   => true,
				'album'     => $made['album'],
				'galleries' => count( $made['galleries'] ),
				'content'   => (string) ( $made['content'] ?? '' ),
			)
		);
	}

	/**
	 * POST /patterns/import.
	 *
	 * The markup is returned to the editor UNESCAPED and is parsed there — it is
	 * block markup, and escaping it would destroy the delimiter comments that make
	 * it a pattern. It never touches this site's database on the way through: the
	 * editor parses it into blocks and the user saves the post as they always do,
	 * so it passes through core's own save-time filtering like any other content.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function import_pattern( WP_REST_Request $request ) {
		$markup = $this->library->import( (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $markup ) ) {
			return $markup;
		}

		return rest_ensure_response(
			array(
				'success' => true,
				'rawData' => $markup,
			)
		);
	}

	/**
	 * GET /patterns/favorites.
	 *
	 * @return WP_REST_Response
	 */
	public function get_favorites() {
		return rest_ensure_response( array( 'favorites' => $this->library->favorites() ) );
	}

	/**
	 * POST /patterns/favorites.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function toggle_favorite( WP_REST_Request $request ) {
		$favorites = $this->library->toggle_favorite(
			(int) $request->get_param( 'id' ),
			(string) $request->get_param( 'action' )
		);

		return rest_ensure_response( array( 'favorites' => $favorites ) );
	}
}
