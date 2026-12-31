<?php
/**
 * Trash for saved galleries and albums.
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
 * How a saved gallery or album leaves the site: to the Trash first, as every
 * WordPress post does, and from there for good — ShapedGallery Pro's class (§26),
 * so a site moving between the builds finds one Trash with one set of rules.
 *
 * Core's post editor always offered Move to Trash for this post type, so a trashed
 * gallery was possible all along; Galleries & Albums lists the Trash, restores from
 * it and deletes from it, and its own Delete moves to the Trash too, so the two
 * screens follow one rule. A trashed gallery renders for nobody (see
 * {@see \ShapedPlugin\ShapedGallery\Frontend\Frontend}) and every placement,
 * shortcode and album entry that names it comes back on restore, since they all
 * address it by id.
 *
 * A site that turns the Trash off (`EMPTY_TRASH_DAYS` 0) gets what core does there:
 * a delete is permanent, and the screen asks before it.
 *
 * @since 1.2.4
 */
final class GalleryTrash {

	/**
	 * The statuses a gallery comes back as from the Trash.
	 *
	 * @var string[]
	 */
	const RESTORABLE = array( 'publish', 'draft', 'pending', 'private', 'future' );

	/**
	 * Hook the restore status.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_filter( 'wp_untrash_post_status', array( $this, 'restore_status' ), 10, 3 );
	}

	/**
	 * Whether a delete goes to the Trash on this site.
	 *
	 * @return bool
	 */
	public static function enabled(): bool {
		return self::days() > 0;
	}

	/**
	 * Days an item stays in the Trash before WordPress deletes it for good.
	 *
	 * @return int 0 when the Trash is off.
	 */
	public static function days(): int {
		return defined( 'EMPTY_TRASH_DAYS' ) ? max( 0, (int) EMPTY_TRASH_DAYS ) : 30;
	}

	/**
	 * Restore a gallery to the status it was trashed from.
	 *
	 * Core restores every post as a draft since 5.6, so that restoring cannot publish
	 * something by surprise. Here a draft is the surprise: a gallery's shortcode and
	 * placements stay on their pages while it is in the Trash, and a published
	 * gallery restored as a draft would leave them empty for visitors with nothing
	 * on screen saying why. So a gallery comes back as it went — the premium build
	 * does the same, so a downgrade changes nothing here.
	 *
	 * @param string $new_status      Status core would restore to.
	 * @param int    $post_id         Post id.
	 * @param string $previous_status Status before it was trashed.
	 * @return string
	 */
	public function restore_status( $new_status, $post_id, $previous_status ) {
		if ( PostType::POST_TYPE !== get_post_type( (int) $post_id ) ) {
			return $new_status;
		}

		return in_array( $previous_status, self::RESTORABLE, true ) ? (string) $previous_status : (string) $new_status;
	}

	/**
	 * Move a gallery to the Trash — or delete it, where the Trash is off.
	 *
	 * @param \WP_Post $post Gallery post.
	 * @return string|\WP_Error `trashed` or `deleted`.
	 */
	public static function trash( \WP_Post $post ) {
		if ( 'trash' === $post->post_status ) {
			return new \WP_Error(
				'shaped_gallery_already_trashed',
				__( 'It is already in the Trash.', 'easy-lightbox-wp' ),
				array( 'status' => 409 )
			);
		}

		if ( ! self::enabled() ) {
			return self::delete( $post );
		}

		return wp_trash_post( $post->ID ) ? 'trashed' : self::failed();
	}

	/**
	 * Take a gallery out of the Trash.
	 *
	 * @param \WP_Post $post Gallery post.
	 * @return string|\WP_Error `restored`.
	 */
	public static function restore( \WP_Post $post ) {
		if ( 'trash' !== $post->post_status ) {
			return new \WP_Error(
				'shaped_gallery_not_trashed',
				__( 'It is not in the Trash.', 'easy-lightbox-wp' ),
				array( 'status' => 409 )
			);
		}

		return wp_untrash_post( $post->ID ) ? 'restored' : self::failed();
	}

	/**
	 * Delete a gallery for good.
	 *
	 * @param \WP_Post $post Gallery post.
	 * @return string|\WP_Error `deleted`.
	 */
	public static function delete( \WP_Post $post ) {
		return wp_delete_post( $post->ID, true ) ? 'deleted' : self::failed();
	}

	/**
	 * Ids of trashed galleries and albums, oldest trashed first — Empty Trash's
	 * batch.
	 *
	 * `$skip` is what earlier rounds of the same Empty Trash could not delete. Without
	 * it, a batch made entirely of such posts (another user's, under a role that may
	 * not delete those, or one a plugin's filter vetoes) came back every round, so the
	 * run ended there and every newer trashed post stayed.
	 *
	 * @param int   $limit Most ids.
	 * @param array $skip  Ids to leave out.
	 * @return int[]
	 */
	public static function ids( int $limit, array $skip = array() ): array {
		$query = array(
			'post_type'      => PostType::POST_TYPE,
			'post_status'    => 'trash',
			'posts_per_page' => max( 1, $limit ),
			'fields'         => 'ids',
			'orderby'        => 'modified',
			'order'          => 'ASC',
			'no_found_rows'  => true,
		);

		$skip = array_values( array_filter( array_map( 'intval', array_filter( $skip, 'is_numeric' ) ), static fn( int $id ): bool => $id > 0 ) );
		if ( $skip ) {
			$query['post__not_in'] = $skip;
		}

		return array_map( 'intval', get_posts( $query ) );
	}

	/**
	 * How many galleries and albums are in the Trash.
	 *
	 * @return int
	 */
	public static function count(): int {
		$counts = wp_count_posts( PostType::POST_TYPE );

		return (int) ( $counts->trash ?? 0 );
	}

	/**
	 * When a post went to the Trash, as a Unix time.
	 *
	 * @param int $post_id Post id.
	 * @return int 0 when unknown.
	 */
	public static function trashed_at( int $post_id ): int {
		return (int) get_post_meta( $post_id, '_wp_trash_meta_time', true );
	}

	/**
	 * The error for a write WordPress refused.
	 *
	 * @return \WP_Error
	 */
	private static function failed(): \WP_Error {
		return new \WP_Error(
			'shaped_gallery_trash_failed',
			__( 'That could not be done. Please try again.', 'easy-lightbox-wp' ),
			array( 'status' => 500 )
		);
	}
}
