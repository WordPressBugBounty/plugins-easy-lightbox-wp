<?php
/**
 * Tells the editor which page an album was made on.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Rest;

use ShapedPlugin\ShapedGallery\Core\AlbumNaming;
use ShapedPlugin\ShapedGallery\Core\PostType;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * An album's home page, read by a placement to know whether it may edit the album.
 *
 * A placement edited the saved album it shows from any page, so a user who placed
 * an album with "Use a Saved Album" and changed its Columns for that page changed
 * every page that shows it. The album's own settings now open in place only on its
 * home — the page it was made on, with Add Galleries, an Album Demo's Insert or a
 * placement's Make a Copy ({@see AlbumNaming::home_of()}). Everywhere else the
 * placement shows the album without its settings (`app/blocks/gallery/album/home.js`).
 *
 * Read-only, and only in the `edit` context: the editor reads the album with
 * `context=edit` already, and nothing writes a home through REST — the server
 * records it when it makes the album.
 *
 * ShapedGallery Pro's class, unchanged.
 *
 * @since 1.2.5
 */
final class AlbumHome {

	/**
	 * REST field on a saved gallery or album.
	 *
	 * @var string
	 */
	const FIELD = 'shaped_gallery_home';

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register' ) );
	}

	/**
	 * Register the field.
	 *
	 * @return void
	 */
	public function register(): void {
		register_rest_field(
			PostType::POST_TYPE,
			self::FIELD,
			array(
				'get_callback' => array( $this, 'read' ),
				'schema'       => array(
					'description' => __( 'The post this album was made on, the one page where its placement edits it (0: none).', 'easy-lightbox-wp' ),
					'type'        => 'integer',
					'context'     => array( 'edit' ),
					'readonly'    => true,
				),
			)
		);
	}

	/**
	 * The field's value.
	 *
	 * @param array $post Prepared post data.
	 * @return int
	 */
	public function read( $post ): int {
		return AlbumNaming::home_of( (int) ( $post['id'] ?? 0 ) );
	}
}
