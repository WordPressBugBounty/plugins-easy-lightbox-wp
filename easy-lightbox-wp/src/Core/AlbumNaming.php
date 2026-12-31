<?php
/**
 * An album made on a page is named after that page, and keeps up with its title.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Core;

use ShapedPlugin\ShapedGallery\Blocks\BlockReference;
use ShapedPlugin\ShapedGallery\Frontend\Frontend;
use ShapedPlugin\ShapedGallery\Modules\Albums;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * The name an album gets from the page it was made on.
 *
 * The editor's Add Galleries makes the album the moment galleries are picked, and
 * names it after the page's title as it is at that moment ("Summer album"). On a
 * new page that title is usually still empty, so the album was saved as "Untitled
 * Album" — a real post title, not a fallback — and nothing ever changed it: the
 * album is its own post, setting the page's title later does not reach it, and a
 * visitor who opened one of its galleries read "Back to Untitled Album".
 *
 * So the name follows the page. An album keeps the page it was named for
 * ({@see self::FOR_KEY}) and the name it was given ({@see self::GIVEN_KEY}); each
 * time that page is saved with a title, an album it places that still carries the
 * given name is renamed after it. Renaming the album by hand — the block's Album
 * name field, or its own editor — leaves it with a name that is no longer the given
 * one, and from then on the page never renames it again.
 *
 * An album that predates this, or was made with no name in the dashboard, has no
 * page of its own; while it is still called "Untitled Album", the first page that
 * places it and is saved with a title adopts it. Either way the rename happens only
 * when whoever saves the page may edit the album — the same person could have
 * renamed it by hand — so a scheduled page going live on cron renames nothing. Nor
 * while the Albums module is off: albums are hidden then, and nothing stored is
 * rewritten (§26).
 *
 * The title is written on its own, straight to the row. A full post update would
 * move the album's modified time — the version {@see \ShapedPlugin\ShapedGallery\Rest\AlbumEdits}
 * holds a placement's change to, so a placement of the album open on another page
 * would be refused its next change for what is only a new name — and would run the
 * album's content back through the saving user's content filters. The page whose
 * save renamed it shows the new name at once: its response hands back the album,
 * and the placement reads the album again when the name differs at the same
 * version (`useAlbumSync.js`). Any other editor that loaded the album before shows
 * the old name until it reloads, but cannot write it back: core saves only the
 * fields an editor changed, and a title typed there is a rename by hand.
 *
 * The page an album was made on is also its home: the one page whose placement
 * edits the album's settings in place, every other page showing it read-only
 * ({@see \ShapedPlugin\ShapedGallery\Rest\AlbumHome}). An Album Demo inserted on a
 * page is made there too but keeps the demo's name, so it gets a home and no given
 * name ({@see self::remember_home()}), which no title ever matches.
 *
 * An album made on a page before homes existed (1.2.4) stored no page, so after the
 * update every placement of it would be read-only — the page it was built on included,
 * which until then edited it in place. {@see self::adopt_legacy_homes()} closes that
 * once, from the update runner: it gives such an album the one page that still shows
 * it under the name that page's title gave it ({@see self::legacy_home()}).
 *
 * ShapedGallery Pro's class, plus the module switch; the post types it follows are
 * {@see GalleryUsage::host_types()}, Pro's `PageGalleries::post_types()`.
 *
 * @since 1.2.5
 */
final class AlbumNaming {

	/**
	 * Meta key on an album: the id of the post it is named after, or was made on.
	 *
	 * @var string
	 */
	const FOR_KEY = '_shaped_gallery_named_for';

	/**
	 * Meta key on an album: the name it was last given from that post's title.
	 *
	 * @var string
	 */
	const GIVEN_KEY = '_shaped_gallery_given_name';

	/**
	 * Post statuses a page is not followed in: not yet a page, or on its way out.
	 *
	 * @var string[]
	 */
	const SKIPPED_STATUSES = array( 'auto-draft', 'inherit', 'trash' );

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		// After the post, its meta and its terms are all saved — and fired once for a
		// REST save too, which defers it to the end of the request.
		add_action( 'wp_after_insert_post', array( $this, 'on_saved' ), 10, 2 );
	}

	/**
	 * Rename the albums a just-saved post names.
	 *
	 * @param int      $post_id Post id.
	 * @param \WP_Post $post    Post.
	 * @return void
	 */
	public function on_saved( $post_id, $post ): void {
		if ( $post instanceof \WP_Post ) {
			self::follow( $post );
		}
	}

	/**
	 * The name an album takes from a page title: "<title> album", or the title as it
	 * is when it already holds the word as a whole word ("Summer Album", "Album
	 * 2026"). The PHP twin of `app/blocks/gallery/album/naming.js`, from the same
	 * translated string, so the editor and this never name one album two ways.
	 *
	 * @param string $title Page title.
	 * @return string Name ('' for an empty title).
	 */
	public static function name_after( string $title ): string {
		$base = trim( $title );
		if ( '' === $base ) {
			return '';
		}

		/* translators: %s: the page title. */
		$template = __( '%s album', 'easy-lightbox-wp' );
		$word     = trim( sprintf( $template, '' ) );

		// Not preceded or followed by a letter or digit: a whole word, punctuation aside.
		if ( '' !== $word && preg_match( '/(?<![\p{L}\p{N}])' . preg_quote( $word, '/' ) . '(?![\p{L}\p{N}])/iu', $base ) ) {
			return $base;
		}

		return sprintf( $template, $base );
	}

	/**
	 * A post title as plain text: entities decoded, then tags and stray
	 * whitespace removed.
	 *
	 * @param string $title Stored post title.
	 * @return string
	 */
	public static function plain( string $title ): string {
		return sanitize_text_field( html_entity_decode( $title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	}

	/**
	 * Whether a title is the name an album gets when nothing named it.
	 *
	 * The English one counts too: a site that changed its language keeps the albums
	 * it named before.
	 *
	 * @param string $title Album title.
	 * @return bool
	 */
	public static function is_placeholder( string $title ): bool {
		$title = trim( $title );

		return '' !== $title && ( __( 'Untitled Album', 'easy-lightbox-wp' ) === $title || 'Untitled Album' === $title );
	}

	/**
	 * Whether the page being saved may rename an album.
	 *
	 * Pure, so the rule is tested without WordPress.
	 *
	 * @param int    $named_for The post the album is named after (0: none).
	 * @param string $given     The name it was given from that post.
	 * @param string $title     The album's title now.
	 * @param int    $page_id   The page being saved.
	 * @param bool   $can_edit  Whether whoever saves the page may edit the album.
	 * @return bool
	 */
	public static function follows( int $named_for, string $given, string $title, int $page_id, bool $can_edit ): bool {
		// Saving a page renames an album only for someone who could rename it
		// themselves: a Contributor's page must not rename an administrator's album.
		if ( ! $can_edit ) {
			return false;
		}

		if ( $named_for > 0 ) {
			// Its own page, and nobody renamed it since. No given name: a home only
			// (an inserted Album Demo), never named after the page.
			return '' !== $given && $named_for === $page_id && $given === $title;
		}

		// No page of its own: adopted while it is still the placeholder.
		return self::is_placeholder( $title );
	}

	/**
	 * Remember which post an album is named after, and the name that gave it.
	 *
	 * @param int    $album_id Album post id.
	 * @param int    $page_id  The post it is named after.
	 * @param string $name     The name it has now.
	 * @return void
	 */
	public static function remember( int $album_id, int $page_id, string $name ): void {
		if ( $album_id <= 0 || $page_id <= 0 ) {
			return;
		}

		update_post_meta( $album_id, self::FOR_KEY, $page_id );
		// Slashed: update_post_meta() unslashes, and a name may hold a backslash.
		update_post_meta( $album_id, self::GIVEN_KEY, wp_slash( $name ) );
	}

	/**
	 * Tie a new album to the page it was made on, by the name it was made with.
	 *
	 * Add Galleries names a new album after the page unless the user types a name of
	 * their own into its Album Details. The page's name is remembered as given, so
	 * the album keeps up with the page's title ({@see self::remember()}); a name of
	 * the user's own makes the page its home alone ({@see self::remember_home()}),
	 * as a rename by hand would — the next save of the page would otherwise rename
	 * it straight back. A typed placeholder ("Untitled Album") is no name, so it
	 * still follows the page.
	 *
	 * @param int    $album_id Album post id.
	 * @param int    $page_id  The post it was made on (from {@see self::page_for()}).
	 * @param string $name     The name it was saved with.
	 * @param bool   $own      Whether the user typed that name.
	 * @return void
	 */
	public static function settle_new( int $album_id, int $page_id, string $name, bool $own ): void {
		if ( $own && '' !== trim( $name ) && ! self::is_placeholder( $name ) ) {
			self::remember_home( $album_id, $page_id );
			return;
		}

		self::remember( $album_id, $page_id, $name );
	}

	/**
	 * Make a post an album's home without naming the album after it.
	 *
	 * For an album made on a page that keeps a name of its own — an inserted Album
	 * Demo. With no given name, {@see self::follows()} never renames it after the
	 * page, and with a page of its own no other page adopts it.
	 *
	 * @param int $album_id Album post id.
	 * @param int $page_id  The post it was made on (from {@see self::page_for()}).
	 * @return void
	 */
	public static function remember_home( int $album_id, int $page_id ): void {
		if ( $album_id <= 0 || $page_id <= 0 ) {
			return;
		}

		update_post_meta( $album_id, self::FOR_KEY, $page_id );
	}

	/**
	 * The post an album was made on — its home — or 0 for none.
	 *
	 * @param int $album_id Album post id.
	 * @return int
	 */
	public static function home_of( int $album_id ): int {
		return $album_id > 0 ? (int) get_post_meta( $album_id, self::FOR_KEY, true ) : 0;
	}

	/**
	 * The page an album made before homes existed was made on, or 0 when its
	 * placements cannot say.
	 *
	 * Add Galleries has always named a new album after its page with
	 * {@see self::name_after()}'s rule, so a page still titled what named the album is
	 * where it was made — exactly one such page, since two equally titled pages leave
	 * the question open. With none, an album still called "Untitled Album" was made
	 * on a page that had no title yet; it is that page only when nothing else shows
	 * it. Anything else — a renamed album, an album made in the dashboard and placed
	 * with Use a Saved Album — stays without a home, as an album made in the dashboard
	 * is today: shown read-only, with Edit Original.
	 *
	 * Pure, so the rule is tested without WordPress.
	 *
	 * @param string            $album_title The album's title as stored.
	 * @param array<int,string> $pages       The posts showing it: id => title as stored.
	 * @return int
	 */
	public static function legacy_home( string $album_title, array $pages ): int {
		$title = self::plain( $album_title );
		if ( '' === $title || array() === $pages ) {
			return 0;
		}

		$named = array();
		foreach ( $pages as $page_id => $page_title ) {
			if ( self::name_after( self::plain( (string) $page_title ) ) === $title ) {
				$named[] = (int) $page_id;
			}
		}

		if ( array() !== $named ) {
			return 1 === count( $named ) ? $named[0] : 0;
		}

		return 1 === count( $pages ) && self::is_placeholder( $title ) ? (int) array_key_first( $pages ) : 0;
	}

	/**
	 * Give every album made before homes existed the page it was made on.
	 *
	 * Run once, by {@see Updates}. It reads only albums with no page recorded, so a
	 * second run — the free build after Pro, or the reverse — changes nothing already
	 * settled. The page becomes the album's home AND its name source, exactly as Add
	 * Galleries records one now ({@see self::remember()}): the album's current title
	 * is the given name, so it keeps following the page's title until renamed by hand.
	 *
	 * Placements are read from every post whose content holds a placement or the
	 * shortcode — two unindexed searches, acceptable once per site and never on a
	 * render. A post in the Trash shows nothing, so it is no album's home; the post
	 * types are the ones a placement edits in ({@see GalleryUsage::host_types()}).
	 *
	 * @return int[] The albums given a home.
	 */
	public static function adopt_legacy_homes(): array {
		$albums = get_posts(
			array(
				'post_type'      => PostType::POST_TYPE,
				'post_status'    => 'any',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'no_found_rows'  => true,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Once per site, from the update runner; never on a render.
				'meta_query'     => array(
					array(
						'key'   => GalleryMeta::KIND_KEY,
						'value' => GalleryMeta::KIND_ALBUM,
					),
					array(
						'key'     => self::FOR_KEY,
						'compare' => 'NOT EXISTS',
					),
				),
			)
		);
		if ( array() === $albums ) {
			return array();
		}

		// Album id => the posts showing it, id => title.
		$shown = array_fill_keys( array_map( 'intval', $albums ), array() );
		$hosts = GalleryUsage::host_types();
		$posts = array_unique(
			array_merge(
				ContentQuery::holding( ContentQuery::contains( '<!-- wp:' . BlockReference::BLOCK, '"ref":' ) ),
				ContentQuery::holding( ContentQuery::contains( '[' . Frontend::TAG ) )
			)
		);
		foreach ( $posts as $post_id ) {
			$post = get_post( $post_id );
			if ( ! $post instanceof \WP_Post || 'trash' === $post->post_status || ! in_array( $post->post_type, $hosts, true ) ) {
				continue;
			}
			foreach ( GalleryUsage::shown_in( (string) $post->post_content ) as $album_id ) {
				if ( isset( $shown[ $album_id ] ) ) {
					$shown[ $album_id ][ (int) $post->ID ] = (string) $post->post_title;
				}
			}
		}

		$adopted = array();
		foreach ( $shown as $album_id => $pages ) {
			$album = get_post( $album_id );
			if ( ! $album instanceof \WP_Post || ! GalleryMeta::is_album( $album ) ) {
				continue;
			}

			$home = self::legacy_home( (string) $album->post_title, $pages );
			if ( $home > 0 ) {
				self::remember( $album_id, $home, (string) $album->post_title );
				$adopted[] = $album_id;
			}
		}

		return $adopted;
	}

	/**
	 * The post a new album may be named after, or 0.
	 *
	 * Only a post the current user may edit, and never a saved gallery or album: a
	 * request naming someone else's post must not tie an album to it.
	 *
	 * @param int $page_id Post id the editor sent.
	 * @return int
	 */
	public static function page_for( int $page_id ): int {
		if ( $page_id <= 0 ) {
			return 0;
		}

		$page = get_post( $page_id );
		if ( ! $page instanceof \WP_Post || PostType::POST_TYPE === $page->post_type || 'revision' === $page->post_type ) {
			return 0;
		}

		return current_user_can( 'edit_post', $page_id ) ? $page_id : 0;
	}

	/**
	 * Rename the albums a page names, after its title.
	 *
	 * @param \WP_Post $page Post just saved.
	 * @return int[] The albums renamed.
	 */
	public static function follow( \WP_Post $page ): array {
		if ( PostType::POST_TYPE === $page->post_type || 'revision' === $page->post_type || in_array( $page->post_status, self::SKIPPED_STATUSES, true ) ) {
			return array();
		}

		// Every post saved on the site comes through here: the cheap test first.
		$content = (string) $page->post_content;
		if ( ! has_block( BlockReference::BLOCK, $content ) && false === strpos( $content, '[' . Frontend::TAG ) ) {
			return array();
		}

		// Albums switched off are hidden, content included, and nothing stored is
		// rewritten: the page's title reaches its albums once they are back on.
		if ( ! Albums::is_enabled() ) {
			return array();
		}

		// The title as it reads: the editor stores "Nature & Wildlife" as
		// "Nature &amp; Wildlife", and the album's name is shown as plain text.
		$name = self::name_after( self::plain( (string) $page->post_title ) );
		if ( '' === $name ) {
			return array();
		}

		// Pages, posts and synced patterns — not a site template, whose title
		// ("Single Posts") names no album.
		if ( ! in_array( $page->post_type, GalleryUsage::host_types(), true ) ) {
			return array();
		}

		$page_id = (int) $page->ID;
		$renamed = array();
		foreach ( GalleryUsage::shown_in( $content ) as $album_id ) {
			$album = get_post( (int) $album_id );
			if ( ! $album instanceof \WP_Post || PostType::POST_TYPE !== $album->post_type || 'trash' === $album->post_status || ! GalleryMeta::is_album( $album ) ) {
				continue;
			}

			$album_id = (int) $album->ID;
			$title    = (string) $album->post_title;
			$followed = self::follows(
				(int) get_post_meta( $album_id, self::FOR_KEY, true ),
				(string) get_post_meta( $album_id, self::GIVEN_KEY, true ),
				$title,
				$page_id,
				current_user_can( 'edit_post', $album_id )
			);
			if ( ! $followed ) {
				continue;
			}

			if ( $name !== $title ) {
				self::retitle( $album_id, $name );
				$renamed[] = $album_id;
			}
			self::remember( $album_id, $page_id, $name );
		}

		return $renamed;
	}

	/**
	 * Write an album's title and nothing else.
	 *
	 * Core's own status-only publish (`wp_publish_post()`) writes its one column the
	 * same way. Here it keeps the modified time
	 * {@see \ShapedPlugin\ShapedGallery\Rest\AlbumEdits} compares, and keeps the
	 * album's content out of the saving user's content filters.
	 *
	 * @param int    $album_id Album post id.
	 * @param string $name     New title, already plain text.
	 * @return void
	 */
	private static function retitle( int $album_id, string $name ): void {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- One column of one row; the post cache is cleaned right after.
		$wpdb->update( $wpdb->posts, array( 'post_title' => $name ), array( 'ID' => $album_id ), array( '%s' ), array( '%d' ) );
		clean_post_cache( $album_id );
	}
}
