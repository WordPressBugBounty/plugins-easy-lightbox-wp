<?php
/**
 * An album edited from a page saves with that page's own save.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Rest;

use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Core\GalleryUsage;
use ShapedPlugin\ShapedGallery\Core\PostType;
use ShapedPlugin\ShapedGallery\Modules\Albums;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * The album changes a page's placement makes, carried by the page.
 *
 * A placement on a page edits the saved album it shows. Written as edits of the
 * album post, core treated them as a second thing to save: on a draft page the
 * Publish button turned into "Save" and opened the multi-entity panel, and saving
 * said "Site updated." — not what a block's settings do anywhere else. So the
 * placement writes its album changes onto the PAGE instead, as this REST field
 * (`app/blocks/gallery/album/pendingAlbums.js`): the page is what is unsaved,
 * its own Save draft / Publish / Update saves it, and the notices are the page's.
 *
 * The page's save hands the changes over as `{ <album id>: { content?, title?,
 * base } }`. They are written to the album here, the way core's own save of it
 * did — `wp_update_post()`, so the saving user's content filters, `save_post`
 * (GalleryMeta) and revisions all run as they would, and nothing here runs
 * `wp_kses_post()` over block markup (§13). It is not a §4 write route: it rides on
 * core's own save of the page (core's permission check and nonce), and writes only
 * a saved album the user could already save through core's route for it. The album
 * is published and shared, so the change shows on every page that shows it, as the
 * placement's sidebar says. Nothing is stored on the page.
 *
 * - Who may: only a user who may edit that album; anything else refuses the whole
 *   save before the page is written ({@see self::check()}). While the Albums module
 *   is off, nobody: albums are hidden then (§26), and a save that still carries a
 *   change to one is refused the same way, as `POST /albums` is.
 * - A newer album: a content change made from an older version than the album's
 *   current one is refused with a 409 — writing it would undo the newer change. The
 *   page itself has been saved by then; the album is not.
 * - What the editor reads back: a save's response carries each album the page
 *   places as it now stands (content, title, version), so the placement shows the
 *   saved album without loading it again. A name
 *   {@see \ShapedPlugin\ShapedGallery\Core\AlbumNaming} gave it keeps the album's
 *   version, so the placement reads that album once more to take it up
 *   (`useAlbumSync.js`). A read carries nothing.
 *
 * ShapedGallery Pro's class, plus the module switch. Pro also guards core's own
 * save of an album (its `StaleSaveGuard`), which this build does not have; where a
 * placement still edits the album post (a site template), it saves as it always did
 * here.
 *
 * @since 1.2.5
 */
final class AlbumEdits {

	/**
	 * REST field on every post type an album can be placed in.
	 *
	 * @var string
	 */
	const FIELD = 'shaped_gallery_albums';

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register' ) );
	}

	/**
	 * Register the field, and the check that runs before a page is written.
	 *
	 * Registered whether or not the Albums module is on: unregistered, a save still
	 * carrying a change would have it silently dropped instead of refused.
	 *
	 * @return void
	 */
	public function register(): void {
		foreach ( GalleryUsage::host_types() as $type ) {
			register_rest_field(
				$type,
				self::FIELD,
				array(
					'get_callback'    => array( $this, 'read' ),
					'update_callback' => array( $this, 'write' ),
					'schema'          => array(
						'description'          => __( 'Changes to the saved albums this post places, saved with it.', 'easy-lightbox-wp' ),
						'type'                 => array( 'object', 'null' ),
						'context'              => array( 'edit' ),
						'additionalProperties' => array(
							'type'       => 'object',
							'properties' => array(
								'content' => array( 'type' => 'string' ),
								'title'   => array( 'type' => 'string' ),
								'base'    => array( 'type' => 'string' ),
							),
						),
					),
				)
			);
			add_filter( 'rest_pre_insert_' . $type, array( $this, 'check' ), 10, 2 );
		}
	}

	/**
	 * Refuse the save outright when it changes an album it may not.
	 *
	 * Before the page is written, so a refusal leaves the page as it was.
	 *
	 * @param \stdClass|\WP_Error $prepared Post about to be written.
	 * @param \WP_REST_Request    $request  The save.
	 * @return \stdClass|\WP_Error
	 */
	public function check( $prepared, $request ) {
		if ( ! $request instanceof \WP_REST_Request || is_wp_error( $prepared ) ) {
			return $prepared;
		}

		foreach ( self::changes( $request->get_param( self::FIELD ) ) as $album_id => $change ) {
			$refused = self::refusal( $album_id );
			if ( null !== $refused ) {
				return $refused;
			}
		}

		return $prepared;
	}

	/**
	 * Write the albums' changes, once the page is saved.
	 *
	 * @param mixed    $value Changes, keyed by album id.
	 * @param \WP_Post $post  The page.
	 * @return true|\WP_Error
	 */
	public function write( $value, $post ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- The `update_callback` signature; each album is written by its own id.
		$changes = self::changes( $value );

		// Every album is checked before the first one is written, so a save that
		// refuses one album writes none of them — never half a page's album changes.
		foreach ( $changes as $album_id => $change ) {
			$refused = self::refusal( $album_id );
			if ( null !== $refused ) {
				return $refused;
			}

			// Only content is held to the version it was made from. A title alone is
			// not: renaming undoes no one else's change to the album's galleries or
			// settings, and a rename made elsewhere by the page's title leaves the
			// version where it was (AlbumNaming writes the title column alone), so a
			// version check here could only refuse renames that are safe.
			if ( isset( $change['content'] ) && ! self::current( get_post( $album_id ), $change['base'] ?? '' ) ) {
				return new \WP_Error(
					'shaped_gallery_stale_save',
					__( 'This page was saved, but an album on it was changed somewhere else after the page was opened, so saving it here would undo that change. The album was not saved. Reload the editor, then make your album changes again.', 'easy-lightbox-wp' ),
					array( 'status' => 409 )
				);
			}
		}

		foreach ( $changes as $album_id => $change ) {
			$fields = array( 'ID' => $album_id );
			if ( isset( $change['content'] ) ) {
				$fields['post_content'] = $change['content'];
			}
			if ( isset( $change['title'] ) ) {
				$fields['post_title'] = $change['title'];
			}

			// Slashed: wp_update_post() unslashes, and block JSON holds backslashes.
			$saved = wp_update_post( wp_slash( $fields ), true );
			if ( is_wp_error( $saved ) ) {
				return $saved;
			}
		}

		return true;
	}

	/**
	 * Each album the page places, as it stands now — in a save's response only.
	 *
	 * Nothing while the Albums module is off: a hidden album is not handed out.
	 *
	 * @param array<string,mixed> $prepared Response data so far.
	 * @param string              $field    Field name.
	 * @param \WP_REST_Request    $request  The request.
	 * @return array<int,array<string,string>>|null
	 */
	public function read( $prepared, $field, $request ) {
		unset( $field );

		if ( ! $request instanceof \WP_REST_Request || 'GET' === $request->get_method() || ! Albums::is_enabled() ) {
			return null;
		}

		$page = get_post( (int) ( $prepared['id'] ?? 0 ) );
		if ( ! $page instanceof \WP_Post ) {
			return null;
		}

		$albums = array();
		foreach ( GalleryUsage::shown_in( (string) $page->post_content ) as $album_id ) {
			$album = get_post( (int) $album_id );
			if ( ! $album instanceof \WP_Post || PostType::POST_TYPE !== $album->post_type || ! GalleryMeta::is_album( $album ) || ! current_user_can( 'edit_post', (int) $album->ID ) ) {
				continue;
			}
			$albums[ (int) $album->ID ] = array(
				'content'      => (string) $album->post_content,
				'title'        => (string) $album->post_title,
				'modified_gmt' => mysql_to_rfc3339( (string) $album->post_modified_gmt ),
			);
		}

		return $albums ? $albums : null;
	}

	/**
	 * The changes in a request, keyed by a positive album id; junk is dropped.
	 *
	 * @param mixed $value Field value.
	 * @return array<int,array<string,string>>
	 */
	public static function changes( $value ): array {
		$out = array();
		if ( ! is_array( $value ) ) {
			return $out;
		}

		foreach ( $value as $key => $change ) {
			$album_id = is_numeric( $key ) ? (int) $key : 0;
			if ( $album_id <= 0 || ! is_array( $change ) ) {
				continue;
			}

			$clean = array();
			foreach ( array( 'content', 'title', 'base' ) as $part ) {
				if ( isset( $change[ $part ] ) && is_string( $change[ $part ] ) ) {
					$clean[ $part ] = $change[ $part ];
				}
			}
			if ( isset( $clean['content'] ) || isset( $clean['title'] ) ) {
				$out[ $album_id ] = $clean;
			}
		}

		return $out;
	}

	/**
	 * Why an album may not be changed from this save, or null when it may.
	 *
	 * The module check runs first, as for `POST /albums`: whoever asks, off is off.
	 *
	 * @param int $album_id Album id.
	 * @return \WP_Error|null
	 */
	private static function refusal( int $album_id ): ?\WP_Error {
		if ( ! Albums::is_enabled() ) {
			return new \WP_Error(
				'shaped_gallery_albums_disabled',
				__( 'The Albums module is switched off.', 'easy-lightbox-wp' ),
				array( 'status' => 403 )
			);
		}

		$album = get_post( $album_id );
		if ( ! $album instanceof \WP_Post || PostType::POST_TYPE !== $album->post_type || 'trash' === $album->post_status || ! GalleryMeta::is_album( $album ) ) {
			return new \WP_Error(
				'shaped_gallery_album_not_found',
				__( 'That album no longer exists.', 'easy-lightbox-wp' ),
				array( 'status' => 404 )
			);
		}

		if ( ! current_user_can( 'edit_post', $album_id ) ) {
			return new \WP_Error(
				'shaped_gallery_album_forbidden',
				__( 'You are not allowed to change this album.', 'easy-lightbox-wp' ),
				array( 'status' => 403 )
			);
		}

		return null;
	}

	/**
	 * Whether a change was made from the album's current version.
	 *
	 * The version is the modified time the editor read, in the form the REST API
	 * gives it (`modified_gmt`), to the second. A change that names none (an older
	 * editor) is let through.
	 *
	 * @param \WP_Post $album Album.
	 * @param string   $base  Version the change was made from.
	 * @return bool
	 */
	private static function current( \WP_Post $album, string $base ): bool {
		return '' === $base || mysql_to_rfc3339( (string) $album->post_modified_gmt ) === $base;
	}
}
