<?php
/**
 * The album "open a gallery" URL contract.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Frontend;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Builds and reads `?sg_album=<album>/<gallery>`.
 *
 * Each part names a saved post by its slug — `?sg_album=travel-2024/summer-in-rome`
 * — so a link says what it opens rather than how the plugin stores it. A post
 * with no slug a visitor may see (a draft, shown only to its editors) is named by
 * its id instead, and so is a gallery the album shows under a title of its own:
 * the gallery's slug comes from ITS title, which the album chose to hide.
 *
 * Reading accepts the slug, the id and any slug the post had before (core keeps
 * them in `_wp_old_slug`), so a link stays good when a draft is published or a
 * post is renamed. A gallery is only ever looked for among the galleries of the
 * album being rendered — never across the site — so the lookup costs no query
 * of its own and two galleries elsewhere can never be confused.
 *
 * The album is named because it is the one identity that is the same wherever the
 * album is shown (a page block, the shortcode, a page builder) and never collides
 * with a duplicate the way a block's `uniqueId` does. So a link copied from one
 * page opens the same gallery on any other page showing that album, and two
 * different albums on one page never answer each other's link. Two copies of the
 * SAME album on one page both answer: picking one would need a render-order
 * counter, which breaks whenever a theme or SEO plugin renders the content twice.
 *
 * The parameter keeps its prefix: a bare `album` or `gallery` may be another
 * plugin's query var or post type, and core would turn the link into a request
 * for that plugin's content.
 *
 * ## Why this is ShapedGallery Pro's class, token for token (§26)
 *
 * The link is stored nowhere the plugin controls: it is in visitors' bookmarks,
 * in shared posts, in search results and in every page cache that kept an album's
 * HTML. A site moves between this build and Pro (§1b) without a migration, so a
 * link either build wrote must open the same gallery in the other. Any difference
 * between the two — one tracking name, one status, one regex character — turns a
 * working link into an album that silently shows its covers instead. So this file
 * is Pro's code exactly, comments aside, and `tests/php/verify-album-link.php`
 * diffs the two, token by token and case by case, whenever Pro's checkout is
 * present. Change the contract in both, or in neither.
 *
 * One parser, one builder, shared by the covers that write the link and the view
 * that reads it, so the two halves cannot drift.
 *
 * @since 1.2.4
 */
final class AlbumLink {

	/**
	 * Query parameter name.
	 *
	 * @var string
	 */
	const PARAM = 'sg_album';

	/**
	 * Post statuses whose slug core keeps unique. A draft's or a pending post's
	 * may be blank or shared with another post, so it is never used as a name.
	 *
	 * @var string[]
	 */
	const NAMED_STATUSES = array( 'publish', 'future', 'private' );

	/**
	 * Parse a raw `sg_album` value into its album and gallery parts.
	 *
	 * Each part comes back in the form core stores a slug in — lowercase, any
	 * non-ASCII letter percent-encoded — so it compares straight against
	 * `post_name`. Anything that cannot be a slug or an id is not a request to open
	 * a gallery, and the album simply shows its covers.
	 *
	 * @param mixed $raw Raw value (anything a query string can hold).
	 * @return array{album:string,gallery:string}|null
	 */
	public static function parse( $raw ): ?array {
		if ( ! is_string( $raw ) || 1 !== substr_count( $raw, '/' ) ) {
			return null;
		}

		list( $album, $gallery ) = array_map( array( self::class, 'normalize' ), explode( '/', $raw ) );
		if ( '' === $album || '' === $gallery ) {
			return null;
		}

		return array(
			'album'   => $album,
			'gallery' => $gallery,
		);
	}

	/**
	 * The `sg_album` value for one gallery of one album.
	 *
	 * @param string $album   Album part ({@see self::name()}).
	 * @param string $gallery Gallery part ({@see self::name()}).
	 * @return string
	 */
	public static function key( string $album, string $gallery ): string {
		return $album . '/' . $gallery;
	}

	/**
	 * The name a link gives a post: its slug, or its id when it has no slug a
	 * visitor may see or the album shows it under another title.
	 *
	 * @param \WP_Post $post      Album or gallery post.
	 * @param bool     $retitled  Whether the album shows the post under a title of its own.
	 * @return string
	 */
	public static function name( \WP_Post $post, bool $retitled = false ): string {
		$slug = $retitled ? '' : self::slug_of( $post );

		return '' !== $slug ? $slug : (string) (int) $post->ID;
	}

	/**
	 * The post a link part names, among the posts it may name.
	 *
	 * A current slug wins over an id, and an id over a slug the post used to
	 * have, so a post whose slug is another one's id is still found by its slug.
	 *
	 * @param \WP_Post[] $posts Candidate posts (the album's galleries, or the album).
	 * @param string     $part  A part from {@see self::parse()}.
	 * @return \WP_Post|null
	 */
	public static function pick( array $posts, string $part ): ?\WP_Post {
		$posts = array_filter(
			$posts,
			static function ( $post ): bool {
				return $post instanceof \WP_Post;
			}
		);

		foreach ( $posts as $post ) {
			if ( self::slug_of( $post ) === $part ) {
				return $post;
			}
		}
		foreach ( $posts as $post ) {
			if ( (string) (int) $post->ID === $part ) {
				return $post;
			}
		}
		foreach ( $posts as $post ) {
			// Core keeps one `_wp_old_slug` row per rename, so every row is wanted, not the first.
			// phpcs:ignore WordPress.WP.GetMetaSingle.Missing -- Pro's line, token for token (see the class docblock).
			if ( in_array( $part, array_map( 'strval', (array) get_post_meta( (int) $post->ID, '_wp_old_slug', false ) ), true ) ) {
				return $post;
			}
		}

		return null;
	}

	/**
	 * What the current request asks to open, if anything.
	 *
	 * @return array{album:string,gallery:string}|null
	 */
	public static function requested(): ?array {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- A read-only view switch on a public page; nothing is written.
		if ( ! isset( $_GET[ self::PARAM ] ) || ! is_string( $_GET[ self::PARAM ] ) ) {
			return null;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- See above.
		return self::parse( sanitize_text_field( wp_unslash( $_GET[ self::PARAM ] ) ) );
	}

	/**
	 * The element id the album's covers and its open gallery both carry, so a link
	 * lands on the album rather than the top of a long page.
	 *
	 * Prefixed, because a bare slug is exactly what a heading anchor or a table of
	 * contents plugin makes from the same words.
	 *
	 * @param int $album Album post id.
	 * @return string
	 */
	public static function anchor( int $album ): string {
		return 'album-' . self::album_name( $album );
	}

	/**
	 * The link a cover opens: this page, with every other query arg kept.
	 *
	 * @param int    $album   Album post id.
	 * @param string $gallery The gallery's part ({@see self::name()}).
	 * @return string Unescaped URL (escape at output).
	 */
	public static function cover_url( int $album, string $gallery ): string {
		return add_query_arg( self::PARAM, self::key( self::album_name( $album ), $gallery ), PageUrl::current() ) . '#' . self::anchor( $album );
	}

	/**
	 * The link back from an open gallery to the album's covers.
	 *
	 * @param int $album Album post id.
	 * @return string Unescaped URL (escape at output).
	 */
	public static function back_url( int $album ): string {
		$base = remove_query_arg( self::PARAM, PageUrl::current() );

		// No base (a REST or ajax response with no post): `?` is "this page, no
		// query", where a bare `#anchor` would stay on the open gallery.
		return ( '' !== $base ? $base : '?' ) . '#' . self::anchor( $album );
	}

	/**
	 * The album's part of a link.
	 *
	 * @param int $album Album post id.
	 * @return string
	 */
	private static function album_name( int $album ): string {
		$post = get_post( $album );

		return $post instanceof \WP_Post ? self::name( $post ) : (string) $album;
	}

	/**
	 * A post's slug, when it is one core keeps unique and a visitor may be shown.
	 *
	 * @param \WP_Post $post Post.
	 * @return string
	 */
	private static function slug_of( \WP_Post $post ): string {
		$slug = (string) ( $post->post_name ?? '' );

		return in_array( $post->post_status, self::NAMED_STATUSES, true ) ? $slug : '';
	}

	/**
	 * One link part in the form core stores a slug in.
	 *
	 * `$_GET` hands it over decoded; core stores a non-ASCII slug percent-encoded in
	 * lowercase, so it is encoded back the same way. A slug is at most 200
	 * characters of letters, digits, `-`, `_` and encoded non-ASCII bytes (`%80`
	 * to `%ff`) — core strips every other character — so anything else names
	 * nothing.
	 *
	 * @param string $part Decoded part.
	 * @return string The part, or '' when it cannot be a slug or an id.
	 */
	private static function normalize( string $part ): string {
		$part = strtolower( rawurlencode( $part ) );

		return strlen( $part ) <= 200 && 1 === preg_match( '/^(?:[a-z0-9_-]|%[89a-f][0-9a-f])+$/', $part ) ? $part : '';
	}
}
