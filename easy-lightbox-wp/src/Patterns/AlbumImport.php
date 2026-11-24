<?php
/**
 * Ready Patterns: rebuild an Album Demo's album on this site.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Patterns;

use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumStyle;
use ShapedPlugin\ShapedGallery\Core\PostType;
use WP_Error;

if ( ! defined( 'WPINC' ) ) {
	die; }

/**
 * Saves a hardened album bundle as this site's own galleries and album.
 *
 * The bundle comes from {@see PatternLibrary::album_bundle()}, already hardened:
 * each gallery is one plain gallery block whose photos are the demo site's absolute
 * URLs — a Ready Pattern's export, gallery by gallery. Here each becomes a published
 * saved gallery, then the album is made from them in the demo's design
 * ({@see AlbumStyle::content()}, with the demo album's own titles and descriptions
 * for its galleries). The result is an album like any the user built: placed on the
 * page by id, edited in Edit Album, its galleries in the Galleries list.
 *
 * **All or nothing.** A failure part-way deletes every post this run created, so an
 * insert that did not happen leaves nothing behind for the user to find and clean.
 *
 * **Every post it makes is tagged** (`SOURCE_META`, the demo it came from), so an
 * imported album and its galleries can be found and removed together later. The
 * tag is a plain post meta row: nothing reads it to decide how anything renders.
 *
 * Writes posts exactly as `GalleryController::save_gallery()` / `create_album()` do
 * — `wp_insert_post()` over `wp_slash()`ed input, so a `\"` inside a block
 * attribute survives the unslash `wp_insert_post()` always runs, and core's own
 * `content_save_pre` still filters a user without `unfiltered_html`. GalleryMeta
 * derives the layout / count meta on `save_post`, as for every other writer.
 *
 * @since 1.1.0
 */
class AlbumImport {

	/**
	 * Post meta marking a gallery or album made from an Album Demo.
	 *
	 * Value: the provider base and the demo's id on it (`<base>#<id>`).
	 *
	 * @var string
	 */
	public const SOURCE_META = '_shaped_gallery_from_demo';

	/**
	 * Whether a gallery or album is sample content an Album Demo brought.
	 *
	 * Read by the editor only (the REST row's `sample`), so an album still showing
	 * the demo's galleries can offer to replace them with the user's own. Rendering
	 * never asks: a sample gallery is shown to visitors like any other.
	 *
	 * @param int $post_id Post id.
	 * @return bool
	 */
	public static function is_sample( int $post_id ): bool {
		return $post_id > 0 && '' !== (string) get_post_meta( $post_id, self::SOURCE_META, true );
	}

	/**
	 * Save a bundle's galleries and album.
	 *
	 * @param array<string,mixed> $bundle Hardened bundle: `{ name, style, galleries }`.
	 * @param string              $source Where it came from, for SOURCE_META.
	 * @return array{album:int,galleries:int[]}|WP_Error
	 */
	public function import( array $bundle, string $source ) {
		$galleries = isset( $bundle['galleries'] ) && is_array( $bundle['galleries'] ) ? array_values( $bundle['galleries'] ) : array();
		if ( ! $galleries ) {
			return new WP_Error(
				'shaped_gallery_patterns_album_empty',
				__( 'That album demo has no galleries to insert.', 'easy-lightbox-wp' ),
				array( 'status' => 422 )
			);
		}

		$created = array();
		$choices = array();

		foreach ( $galleries as $gallery ) {
			$id = $this->insert(
				array(
					'post_title'   => '' !== (string) ( $gallery['title'] ?? '' ) ? (string) $gallery['title'] : __( 'Untitled Gallery', 'easy-lightbox-wp' ),
					'post_content' => (string) ( $gallery['markup'] ?? '' ),
					'post_excerpt' => (string) ( $gallery['description'] ?? '' ),
				),
				$source
			);

			if ( is_wp_error( $id ) ) {
				$this->rollback( $created );
				return $id;
			}

			$created[] = $id;
			$choices[] = array(
				'title'       => (string) ( $gallery['albumTitle'] ?? '' ),
				'description' => (string) ( $gallery['albumDescription'] ?? '' ),
			);
		}

		$name  = (string) ( $bundle['name'] ?? '' );
		$album = $this->insert(
			array(
				'post_title'   => '' !== $name ? $name : __( 'Untitled Album', 'easy-lightbox-wp' ),
				'post_content' => AlbumStyle::content( $bundle['style'] ?? array(), $created, $choices ),
			),
			$source
		);

		if ( is_wp_error( $album ) ) {
			$this->rollback( $created );
			return $album;
		}

		return array(
			'album'     => $album,
			'galleries' => $created,
		);
	}

	/**
	 * Insert one published saved-gallery post and tag it.
	 *
	 * @param array<string,string> $fields Post title, content and (optionally) excerpt.
	 * @param string               $source SOURCE_META value.
	 * @return int|WP_Error New post id.
	 */
	private function insert( array $fields, string $source ) {
		$result = wp_insert_post(
			wp_slash(
				array_merge(
					array(
						'post_type'   => PostType::POST_TYPE,
						'post_status' => 'publish',
					),
					$fields
				)
			),
			true
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		if ( ! (int) $result ) {
			return new WP_Error(
				'shaped_gallery_patterns_album_failed',
				__( 'The album could not be saved on this site.', 'easy-lightbox-wp' ),
				array( 'status' => 500 )
			);
		}

		update_post_meta( (int) $result, self::SOURCE_META, $source );

		return (int) $result;
	}

	/**
	 * Delete, for good, the posts a failed run made.
	 *
	 * @param int[] $ids Post ids.
	 * @return void
	 */
	private function rollback( array $ids ): void {
		foreach ( $ids as $id ) {
			wp_delete_post( $id, true );
		}
	}
}
