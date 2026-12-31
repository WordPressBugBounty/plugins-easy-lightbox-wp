<?php
/**
 * Saved galleries as album tiles.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Providers;

use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Core\PostType;
use ShapedPlugin\ShapedGallery\Core\ProFeatures;
use ShapedPlugin\ShapedGallery\Frontend\AlbumLink;
use ShapedPlugin\ShapedGallery\Frontend\Frontend;
use ShapedPlugin\ShapedGallery\Frontend\GalleryVisibility;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * The provider whose items are saved galleries — what makes a gallery block an
 * album.
 *
 * An album stores only references: each item is a gallery post id plus the album's
 * own choices for it (a cover, a title, a description — empty means "use the
 * gallery's"). This provider turns those ids into ordinary MediaItems — one cover
 * image per gallery, its title, its description, an "N photos" line and the link
 * that opens it — so the existing renderer draws an album with no album-specific
 * markup: the layout, gaps, hover and content all come for free.
 *
 * A gallery this visitor cannot open is never offered as a cover: missing, trashed,
 * unpublished (for anyone who could not edit it), set to private visibility, or
 * itself an album. Because the provider does not keep unresolved items
 * ({@see self::keeps_unresolved()}), such a gallery leaves the album rather than
 * coming back from the album's stored copy. A password-protected gallery keeps its
 * tile but not its picture — one photo would otherwise leak from a gallery its
 * author locked — and opening it shows the gallery's own password form.
 *
 * ShapedGallery Pro's provider, less what this build does not have: no watermark
 * service (Pro marks each cover with its gallery's watermark), no filter or motion
 * options to lock, and album layouts read from the capability map (§26) instead of
 * spelled here — Grid and Masonry in this build; Pro adds the Carousel, Metro,
 * Justified and Staggered.
 *
 * @since 1.2.4
 */
final class GalleriesProvider extends Abstract_Media_Provider {

	/**
	 * Provider id, stored in the album block's `provider` attribute.
	 *
	 * @var string
	 */
	const ID = GalleryMeta::ALBUM_PROVIDER;

	/**
	 * Provider id.
	 *
	 * @return string
	 */
	public function get_id(): string {
		return self::ID;
	}

	/**
	 * Label.
	 *
	 * @return string
	 */
	public function get_label(): string {
		return __( 'Saved Galleries', 'easy-lightbox-wp' );
	}

	/**
	 * Icon — none; the album has its own UI rather than a media-source rail entry.
	 *
	 * @return string
	 */
	public function get_icon(): string {
		return '';
	}

	/**
	 * Always available: saved galleries live in this site's database.
	 *
	 * @return bool
	 */
	public function is_available(): bool {
		return true;
	}

	/**
	 * Albums are part of this build (a Free album is limited by the capability map,
	 * not withheld), so the source is not a Pro one.
	 *
	 * @return bool
	 */
	public function is_pro(): bool {
		return false;
	}

	/**
	 * Album layouts: the capability map's (`albumProLayouts`) — a grid of covers, and
	 * Masonry, which shows each cover at its photo's own shape; plus the Carousel,
	 * Metro, Justified and Staggered when Pro is the build running. The first is
	 * where `GalleryOptions::normalize()` moves any other stored layout.
	 *
	 * @return string[]
	 */
	public function layouts(): array {
		return ProFeatures::available( 'albumProLayouts' );
	}

	/**
	 * A cover opens its gallery, so the click action is the link and nothing that
	 * would compete with it applies: no lightbox, no Ajax pagination (its windows
	 * render over REST, where there is no page for a cover to link back to). A
	 * cover's title and description are the gallery's (or the album's for it), never
	 * an attachment caption, so the two text sources are fixed too. (Pro also locks
	 * its category filter, search and motion here; this build has none of them.)
	 *
	 * @return array<string,mixed>
	 */
	public function locked_options(): array {
		return array(
			'clickAction'    => 'url',
			'content'        => array(
				'imageTitleSource'       => 'title',
				'imageDescriptionSource' => 'description',
			),
			'ajaxPagination' => array( 'enable' => false ),
		);
	}

	/**
	 * A gallery the fetch did not return is gone for this visitor; never render the
	 * album's stored reference in its place.
	 *
	 * @return bool
	 */
	public function keeps_unresolved(): bool {
		return false;
	}

	/**
	 * Every cover links to its gallery.
	 *
	 * @return bool
	 */
	public function owns_links(): bool {
		return true;
	}

	/**
	 * Resolve gallery ids to cover MediaItems, in the order asked.
	 *
	 * Only the render path asks: it alone knows which saved album is being rendered
	 * (`owner`), and a cover's link names that album. A block that is not a saved
	 * album therefore resolves to nothing, as does any call without ids (the media
	 * manager's browse path — galleries are picked in the album's own window).
	 *
	 * The owner arrives from the block's `galleryId`, which an author can set to any
	 * post id — core's block-renderer endpoint takes it from anyone who can edit
	 * posts. Its slug goes into every cover link, so it must be a saved gallery this
	 * request may see ({@see Frontend::is_viewable()}); anything else is no saved
	 * album, and resolves to nothing like one.
	 *
	 * @param array $args Fetch args: ids, owner, items (the album's stored entries), size, srcset.
	 * @return array<int,array<string,mixed>>
	 */
	public function fetch( array $args ): array {
		$owner = (int) ( $args['owner'] ?? 0 );
		$ids   = self::ids( $args['ids'] ?? array() );
		if ( $owner <= 0 || ! $ids ) {
			return array();
		}

		$album = get_post( $owner );
		if ( ! $album instanceof \WP_Post || ! Frontend::is_viewable( $album ) ) {
			return array();
		}

		$hints     = self::cover_hints( is_array( $args['items'] ?? null ) ? $args['items'] : array() );
		$galleries = self::open_galleries( $ids );

		$wanted = array();
		foreach ( $galleries as $id => $gallery ) {
			$image = $hints[ $id ]['image'] ?? 0;
			// A locked gallery's own photos stay behind its password. The album's own
			// image for it is the album author's choice to show, so that one does —
			// and with no attributes there is no first photo for it to fall back to.
			if ( $gallery['locked'] && $image <= 0 ) {
				continue;
			}
			$wanted[ $id ] = array(
				'attrs' => $gallery['locked'] ? array() : $gallery['attrs'],
				'image' => $image,
			);
		}

		$covers = GalleryCover::resolve(
			$wanted,
			isset( $args['size'] ) ? sanitize_key( (string) $args['size'] ) : 'large',
			! empty( $args['srcset'] )
		);

		$items = array();
		foreach ( $ids as $id ) {
			if ( isset( $galleries[ $id ] ) ) {
				$items[] = self::item( $galleries[ $id ], $covers[ $id ] ?? array(), $owner, ! empty( $hints[ $id ]['retitled'] ) );
			}
		}

		return $items;
	}

	/**
	 * The galleries among `$ids` this request may open, keyed by id.
	 *
	 * @param int[] $ids Gallery post ids.
	 * @return array<int,array{post:\WP_Post,attrs:array<string,mixed>,options:array<string,mixed>,locked:bool}>
	 */
	private static function open_galleries( array $ids ): array {
		$posts = get_posts(
			array(
				'post_type'              => PostType::POST_TYPE,
				'post__in'               => $ids,
				'post_status'            => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'posts_per_page'         => count( $ids ),
				'orderby'                => 'post__in',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
			)
		);

		$open = array();
		foreach ( $posts as $post ) {
			if ( ! Frontend::is_viewable( $post ) ) {
				continue;
			}

			$attrs = GalleryMeta::gallery_attributes( (string) $post->post_content );
			if ( GalleryMeta::KIND_ALBUM === GalleryMeta::kind_of( $attrs ) ) {
				continue;
			}

			$options = GalleryOptions::normalize( $attrs );
			$blocked = GalleryVisibility::blocked_by( $options );
			if ( GalleryVisibility::PRIVATE_MODE === $blocked ) {
				continue;
			}

			$open[ (int) $post->ID ] = array(
				'post'    => $post,
				'attrs'   => $attrs,
				'options' => $options,
				// Either lock: the gallery's own Password mode, or a WordPress post
				// password on its post. A tile shows the same title-only face for both.
				'locked'  => GalleryVisibility::PASSWORD_MODE === $blocked || GalleryVisibility::post_locked( $post ),
			);
		}

		return $open;
	}

	/**
	 * One album tile.
	 *
	 * Title, alt and description are the gallery's own; the album's per-gallery
	 * title and description are stored on its items and laid over these by the
	 * renderer's ordinary override step, where a blank album value falls back to the
	 * gallery's.
	 *
	 * A password-locked gallery gives its tile nothing of its own but its title: no
	 * photo, no count and no description. One photo would leak from a gallery its
	 * author locked, the total is what the gallery's own Ajax window refuses to
	 * disclose, and the description is its author's words behind the lock, as core
	 * hides a protected post's excerpt. What the ALBUM gives it — a cover image, a
	 * description — is the album's, and still shows. The tile is marked `locked`,
	 * so it carries a lock badge, and the count line says why it is empty.
	 *
	 * @param array{post:\WP_Post,attrs:array<string,mixed>,options:array<string,mixed>,locked:bool} $gallery  Open gallery.
	 * @param array<string,mixed>                                                                    $cover    Cover media fields (empty: none).
	 * @param int                                                                                    $owner    Album post id.
	 * @param bool                                                                                   $retitled Whether the album shows the gallery under a title of its own.
	 * @return array<string,mixed> MediaItem.
	 */
	private static function item( array $gallery, array $cover, int $owner, bool $retitled ): array {
		$post   = $gallery['post'];
		$id     = (int) $post->ID;
		$locked = ! empty( $gallery['locked'] );
		$title  = '' !== $post->post_title ? $post->post_title : __( 'Untitled Gallery', 'easy-lightbox-wp' );
		$count  = GalleryMeta::count_of( $gallery['attrs'] );

		$item = array(
			'id'          => $id,
			'type'        => 'image',
			'url'         => (string) ( $cover['url'] ?? '' ),
			'thumb'       => (string) ( $cover['thumb'] ?? '' ),
			'full'        => (string) ( $cover['full'] ?? '' ),
			'width'       => (int) ( $cover['width'] ?? 0 ),
			'height'      => (int) ( $cover['height'] ?? 0 ),
			'alt'         => $title,
			'title'       => $title,
			'caption'     => '',
			'description' => $locked ? '' : self::description( $post ),
			'meta'        => $locked ? __( 'Password protected', 'easy-lightbox-wp' ) : sprintf(
				/* translators: %s: number of items in the gallery. */
				_n( '%s photo', '%s photos', $count, 'easy-lightbox-wp' ),
				number_format_i18n( $count )
			),
			'link'        => AlbumLink::cover_url( $owner, AlbumLink::name( $post, $retitled ) ),
			'provider'    => self::ID,
		);
		if ( $locked ) {
			$item['locked'] = true;
		}

		foreach ( array( 'srcset', 'sizes' ) as $field ) {
			if ( ! empty( $cover[ $field ] ) ) {
				$item[ $field ] = (string) $cover[ $field ];
			}
		}

		return $item;
	}

	/**
	 * A gallery's own description: its excerpt, as plain text.
	 *
	 * Raw `post_excerpt`, never get_the_excerpt() — that would invent a description
	 * from the gallery's block markup and append the theme's "more" text.
	 *
	 * @param \WP_Post $post Gallery post.
	 * @return string
	 */
	public static function description( \WP_Post $post ): string {
		return trim( wp_strip_all_tags( (string) $post->post_excerpt ) );
	}

	/**
	 * Positive, unique gallery ids in their stored order.
	 *
	 * @param mixed $raw Candidate ids.
	 * @return int[]
	 */
	private static function ids( $raw ): array {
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
	 * Each album entry's own choices, keyed by gallery id: its cover image
	 * (`image`, an attachment id; 0 = the gallery's first photo) and whether it
	 * shows the gallery under a title of its own (`retitled`).
	 *
	 * @param array<int,mixed> $entries The album's stored items.
	 * @return array<int,array{image:int,retitled:bool}>
	 */
	private static function cover_hints( array $entries ): array {
		$hints = array();
		foreach ( $entries as $entry ) {
			if ( ! is_array( $entry ) || ! isset( $entry['id'] ) || ! is_numeric( $entry['id'] ) ) {
				continue;
			}
			$hints[ (int) $entry['id'] ] = array(
				'image'    => GalleryCover::image_id( $entry['coverImage'] ?? 0 ),
				'retitled' => is_scalar( $entry['title'] ?? null ) && '' !== trim( (string) $entry['title'] ),
			);
		}

		return $hints;
	}
}
