<?php
/**
 * REST API: the changelog the dashboard's version pill opens.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Rest;

use ShapedPlugin\ShapedGallery\Admin\Menu;
use ShapedPlugin\ShapedGallery\Admin\Changelog;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Registers `GET shaped-gallery/v1/changelog`.
 *
 * Read on demand, when the drawer opens, not printed into the dashboard's config:
 * the first read of a day waits on the store, and that wait belongs to the click
 * that asked for it, not to every dashboard page load.
 *
 * @since 1.2.5
 */
final class ChangelogController {

	const NAMESPACE = 'shaped-gallery/v1';

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	/**
	 * Register the route.
	 *
	 * @return void
	 */
	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/changelog',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'read' ),
				'permission_callback' => array( $this, 'can_read' ),
			)
		);
	}

	/**
	 * Who may read it: whoever may open the dashboard.
	 *
	 * @return bool
	 */
	public function can_read(): bool {
		return current_user_can( Menu::CAPABILITY );
	}

	/**
	 * The changelog, and the public page to fall back on.
	 *
	 * @return \WP_REST_Response
	 */
	public function read(): \WP_REST_Response {
		return new \WP_REST_Response(
			array(
				'html' => Changelog::html(),
				'url'  => Changelog::PAGE_URL,
			),
			200
		);
	}
}
