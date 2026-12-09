<?php
/**
 * The one answer to "how long does the plugin cache its own gallery data".
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Core;

use ShapedPlugin\ShapedGallery\Admin\Settings;
use ShapedPlugin\ShapedGallery\Includes\Functions;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Owns the lifetime of the plugin's own cache entries, i.e. Settings → Advanced
 * Controls → **Clear Cache Timeout** (`cacheTimeout`, whole hours).
 *
 * Separate from {@see MediaCache}, which owns cache *keys* and their invalidation:
 * this class answers only "for how long", so there is one place to change when a
 * new cached resource is added and one place a test can pin.
 *
 * Two caches read it, and they are the two whose staleness is bounded by an event
 * rather than by the clock — which is what makes a user-chosen timeout safe:
 *
 * - The Ajax render context (`shaped_gallery_ctx_<hash>`). The key is a hash of the
 *   normalized attributes, so an edited gallery writes a NEW key; the timeout only
 *   decides how long an orphaned one lingers, plus how long an INLINE (unsaved)
 *   paginated gallery can keep paging — a saved gallery falls back to its CPT
 *   ({@see \ShapedPlugin\ShapedGallery\Rest\GalleryController::resolve_render_context()}).
 * - The media-manager's "Filter by date" month buckets, dropped outright on any
 *   attachment create/update/delete ({@see MediaCache}).
 *
 * The media BROWSE cache deliberately keeps its own short TTL. Its keys carry
 * `MediaCache::version()`, so a CRUD bump makes prior entries unreachable rather
 * than stale — lengthening their lifetime would not keep anything usable alive, it
 * would only leave larger unreadable rows sitting in `wp_options` until they expire.
 *
 * One hook of its own: a changed timeout has to take effect on the next page view,
 * not whenever an entry happens to be rewritten — see {@see self::on_settings_save()}.
 */
class GalleryCache {

	/**
	 * Transient-name prefix for a stashed Ajax render context.
	 *
	 * Declared here rather than spelled at both ends: the renderer writes it and the
	 * `/gallery-page` route reads it, and two literals are two chances to drift.
	 *
	 * @var string
	 */
	const CTX_PREFIX = 'shaped_gallery_ctx_';

	/**
	 * Transient-name prefix for a saved gallery's index of its render contexts.
	 *
	 * Under {@see self::CTX_PREFIX} on purpose: the same prefix purge that clears the
	 * contexts (Clear Cache) clears their index, so the two can never disagree about
	 * what is stored. A context name ends in a 32-character hash and an index name in
	 * a post id, so one can never be mistaken for the other.
	 *
	 * @var string
	 */
	const CTX_INDEX_PREFIX = self::CTX_PREFIX . 'idx_';

	/**
	 * The configured cache lifetime, in seconds.
	 *
	 * Reads the raw option through {@see Functions::get_setting()} rather than
	 * `Settings::get()`: this runs on the render path, and the full getter would run
	 * every module's sanitizer to resolve one integer. The value is still coerced
	 * through the SAME bounds the settings screen enforces, so a row written by
	 * WP-CLI or another plugin cannot produce a zero (never expires) or negative
	 * (already expired) TTL.
	 *
	 * @return int Seconds, always >= 1 hour.
	 */
	public static function ttl(): int {
		$hours   = Settings::clamp_timeout( Functions::get_setting( 'cacheTimeout', Settings::TIMEOUT_DEFAULT ) );
		$seconds = $hours * HOUR_IN_SECONDS;

		/**
		 * Filter the lifetime of the plugin's own cache entries.
		 *
		 * @since 1.0.0
		 *
		 * @param int $seconds Lifetime in seconds, from the Clear Cache Timeout setting.
		 * @param int $hours   The same value in whole hours, as stored.
		 */
		$seconds = (int) apply_filters( 'shaped_gallery_cache_ttl', $seconds, $hours );

		return max( HOUR_IN_SECONDS, $seconds );
	}

	/**
	 * Full transient name for an Ajax render context.
	 *
	 * @param string $hash Content hash of the normalized attributes.
	 * @return string
	 */
	public static function ctx_name( string $hash ): string {
		return self::CTX_PREFIX . $hash;
	}

	/**
	 * Transient name of one saved gallery's index of render contexts.
	 *
	 * @param int $gallery_id Saved gallery (or album) post id.
	 * @return string
	 */
	public static function ctx_index_name( int $gallery_id ): string {
		return self::CTX_INDEX_PREFIX . $gallery_id;
	}

	/**
	 * Store an Ajax render context, writing to the database only when it has to.
	 *
	 * The renderer used to call `set_transient()` on every view of a paginated
	 * gallery. Without an object cache that is one UPDATE of the timeout row per
	 * view, and its value (`time() + ttl`) differs every second — a row lock and a
	 * binlog entry per page view, on a request that otherwise writes nothing. The
	 * lifetime is the Clear Cache Timeout (a day by default, up to 30), so refreshing
	 * it that often bought nothing.
	 *
	 * The name IS the hash of the content, so an entry that exists already holds the
	 * right attributes; only its lifetime is worth touching. It is left alone while
	 * more than half of it remains, which keeps the goal the per-view write served —
	 * a context outlives the page that prints it as long as the page is being
	 * rendered — at one write per half-lifetime instead of one per view.
	 *
	 * Four cases still write, none of them on the steady state:
	 * - no entry (the first view, or after Clear Cache);
	 * - a timeout row with no value row behind it, which `get_transient()` reads as
	 *   "gone" — trusting the timeout alone would leave `/gallery-page` answering 410
	 *   for a context the next reload would not recreate;
	 * - less than half of the lifetime left;
	 * - MORE than the lifetime left, which is an entry written under a longer timeout
	 *   than the one now configured (or pinned by the filter). One rewrite brings it
	 *   under the new bound, so lowering the setting still takes effect.
	 *
	 * With a persistent object cache the transient never reaches `wp_options` and
	 * there is no timeout row to read, so it is simply set, as before. A lifetime of 0
	 * (an integration pinning one gallery) has no timeout either; `update_option()`
	 * skips an identical value, so setting it again costs a read, not a write.
	 *
	 * @since 1.2.5
	 *
	 * @param string              $hash  Content hash of the normalized attributes.
	 * @param array<string,mixed> $attrs Normalized block attributes.
	 * @param int                 $ttl   Lifetime in seconds.
	 * @return void
	 */
	public static function store_ctx( string $hash, array $attrs, int $ttl ): void {
		$name = self::ctx_name( $hash );

		if ( $ttl > 0 && ! wp_using_ext_object_cache() ) {
			$remaining = (int) get_option( '_transient_timeout_' . $name, 0 ) - time();

			if ( $remaining > (int) ( $ttl / 2 ) && $remaining <= $ttl && false !== get_transient( $name ) ) {
				return;
			}
		}

		set_transient( $name, $attrs, $ttl );

		$gallery_id = isset( $attrs['galleryId'] ) && is_numeric( $attrs['galleryId'] ) ? (int) $attrs['galleryId'] : 0;
		if ( $gallery_id > 0 ) {
			self::index_ctx( $gallery_id, $hash, $ttl );
		}
	}

	/**
	 * Record that a saved gallery has this context, so deleting the gallery can remove it.
	 *
	 * A context is named for the hash of its attributes and says nothing of the gallery
	 * it came from, and its hash is printed on every page that showed the gallery. So when
	 * the gallery is deleted for good, nothing can be asked who owned the context — the
	 * route's visibility gate needs the post — and it went on serving the item list until
	 * the lifetime ran out. Finding a gallery's contexts afterwards would take a `LIKE`
	 * scan of `wp_options` and a decode of every row; writing down the hash while it is
	 * being written costs one small transient, and only on the writes
	 * {@see self::store_ctx()} already makes (the first view, a refresh), never in the
	 * steady state.
	 *
	 * The index is `hash => expiry` and prunes itself: an edited gallery writes a new key
	 * every time, so an index that kept the old ones would grow for as long as the gallery
	 * lives. It expires with the longest-lived context it lists (never, if one is pinned),
	 * so there is no row left behind to clean up at uninstall — it is a transient under the
	 * context prefix, which the uninstall and Clear Cache purges already cover.
	 *
	 * Contexts stored before this index existed are not in it, and fall to their own
	 * lifetime as they always did; nothing new is written for them.
	 *
	 * @since 1.2.5
	 *
	 * @param int    $gallery_id Saved gallery (or album) post id.
	 * @param string $hash       Context hash.
	 * @param int    $ttl        The context's lifetime in seconds; 0 never expires.
	 * @return void
	 */
	private static function index_ctx( int $gallery_id, string $hash, int $ttl ): void {
		$name  = self::ctx_index_name( $gallery_id );
		$index = get_transient( $name );
		$index = is_array( $index ) ? $index : array();
		$now   = time();
		$until = $ttl > 0 ? $now + $ttl : 0;

		$pruned = false;
		foreach ( $index as $known => $expires ) {
			if ( (int) $expires > 0 && (int) $expires <= $now ) {
				unset( $index[ $known ] );
				$pruned = true;
			}
		}

		// Already listed with most of its life ahead of it: nothing to write.
		if ( ! $pruned && isset( $index[ $hash ] ) ) {
			$listed = (int) $index[ $hash ];
			if ( ( 0 === $listed && 0 === $until ) || ( $listed > 0 && $until > 0 && $listed - $now > (int) ( $ttl / 2 ) ) ) {
				return;
			}
		}

		$index[ $hash ] = $until;

		// Lives as long as the longest context it lists; one pinned context pins it.
		$life = 0;
		if ( ! in_array( 0, array_map( 'intval', $index ), true ) ) {
			$life = max( 1, max( array_map( 'intval', $index ) ) - $now );
		}
		set_transient( $name, $index, $life );
	}

	/**
	 * A saved gallery is being deleted for good: remove the render contexts it left behind.
	 *
	 * `before_delete_post` runs for every permanent delete — Empty Trash, a delete with
	 * `force`, and WordPress's own purge of an old trashed post — and not for a move to the
	 * Trash, which the route's visibility gate already answers (a trashed gallery is
	 * refused, and comes back with its contexts if it is restored). Reads the index
	 * {@see self::index_ctx()} keeps, so the cost is a lookup per deleted gallery and
	 * nothing per page view.
	 *
	 * @since 1.2.5
	 *
	 * @param int|string    $post_id Post id.
	 * @param \WP_Post|null $post    The post, when the hook passes it.
	 * @return void
	 */
	public function on_gallery_delete( $post_id, $post = null ): void {
		$post_id = (int) $post_id;
		$post    = is_object( $post ) ? $post : get_post( $post_id );
		if ( ! is_object( $post ) || PostType::POST_TYPE !== ( $post->post_type ?? '' ) ) {
			return;
		}

		$name  = self::ctx_index_name( $post_id );
		$index = get_transient( $name );
		if ( is_array( $index ) ) {
			foreach ( array_keys( $index ) as $hash ) {
				// The index is this class's own, but a name is only ever built from a plain
				// token: nothing read from storage becomes part of a key unchecked.
				if ( is_string( $hash ) && 1 === preg_match( '/^[A-Za-z0-9]+$/', $hash ) ) {
					delete_transient( self::ctx_name( $hash ) );
				}
			}
		}
		delete_transient( $name );
	}

	/**
	 * Hook registration.
	 *
	 * A permanent delete of a gallery ({@see self::on_gallery_delete()}), and both halves of
	 * a settings write: `update_option_*` is the ordinary save,
	 * `add_option_*` the first-ever one on a site that has never stored the option
	 * (update_option() takes the add branch there and fires neither of the update
	 * hooks).
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'update_option_' . Settings::OPTION, array( $this, 'on_settings_save' ), 10, 2 );
		add_action( 'add_option_' . Settings::OPTION, array( $this, 'on_settings_add' ), 10, 0 );
		add_action( 'before_delete_post', array( $this, 'on_gallery_delete' ), 10, 2 );
	}

	/**
	 * A settings save: if the timeout moved, drop the entries still holding the old one.
	 *
	 * Without this the new value is invisible until an entry happens to be rewritten —
	 * and for the month buckets that can be *never*: `Functions::media_months()` returns
	 * early on a cache hit, so the only code that stamps a TTL is never reached again.
	 * A user lowering the timeout and finding that nothing changed is indistinguishable
	 * from a setting that does nothing.
	 *
	 * The Ajax render contexts are deliberately NOT touched. `LayoutRenderer::render()`
	 * stores its context through {@see self::store_ctx()}, which rewrites an entry
	 * whose remaining lifetime no longer fits the configured one, so a changed timeout
	 * applies on the next page view by itself; enumerating them would mean a `LIKE`
	 * scan of `wp_options` to delete rows that are about to be rewritten anyway.
	 *
	 * `delete_transient()` also clears an ORPHANED value row — one whose timeout row was
	 * removed by an external cleanup tool or a partial import, which WordPress reads as
	 * "no expiry" and therefore caches permanently. Saving the panel is the recovery
	 * path for that state.
	 *
	 * @param mixed $old_value Previous option value.
	 * @param mixed $value     New option value.
	 * @return void
	 */
	public function on_settings_save( $old_value, $value ): void {
		$before = Settings::clamp_timeout( is_array( $old_value ) ? ( $old_value['cacheTimeout'] ?? Settings::TIMEOUT_DEFAULT ) : Settings::TIMEOUT_DEFAULT );
		$after  = Settings::clamp_timeout( is_array( $value ) ? ( $value['cacheTimeout'] ?? Settings::TIMEOUT_DEFAULT ) : Settings::TIMEOUT_DEFAULT );

		if ( $before === $after ) {
			// Every other panel on the screen writes this option too. Comparing the one
			// value that matters is what keeps a module drawer's save from dropping a
			// cache it has nothing to do with.
			return;
		}

		$this->flush_timeout_scoped();
	}

	/**
	 * The first-ever settings write. No previous value exists to compare, so the
	 * entries a page load may already have cached under the shipped default are
	 * dropped unconditionally — a one-time event, not a per-save cost.
	 *
	 * @return void
	 */
	public function on_settings_add(): void {
		$this->flush_timeout_scoped();
	}

	/**
	 * Drop the cache entries whose lifetime came from the timeout and which nothing
	 * else rewrites on use.
	 *
	 * One entry today, spelled literally rather than behind a list: a second one
	 * belongs here as another line, not as an abstraction over a single case.
	 *
	 * @return void
	 */
	private function flush_timeout_scoped(): void {
		delete_transient( MediaCache::MONTHS_TRANSIENT );
	}

	/**
	 * The transient prefixes Clear Gallery Cache is allowed to delete.
	 *
	 * **An allow-list, never `LIKE '_transient_shaped_gallery_%'`, and that is a security
	 * decision rather than tidiness.** The plugin keeps two other transient families
	 * under the same prefix, and one of them is
	 * {@see \ShapedPlugin\ShapedGallery\Frontend\GalleryPassword}'s `shaped_gallery_pwd_try_`
	 * brute-force counters: a blanket wipe would hand an attacker who is mid-lockout a
	 * fresh set of attempts, from a button whose copy promises only to clear cached
	 * gallery data. `shaped_gallery_pwd_` unlock tokens are excluded by the same prefix.
	 *
	 * `shaped_gallery_update_` is left alone on its own merits: it is the update
	 * payload, where clearing buys a needless round-trip to the store.
	 *
	 * @return array<int,string>
	 */
	private static function flushable_prefixes(): array {
		return array(
			// Ajax render contexts. The one family that MUST be enumerated: its key is
			// a content hash, not a version, so nothing makes an old entry unreachable.
			self::CTX_PREFIX,
			// Browse pages and the date-filter month buckets — `shaped_gallery_media_…`
			// and `shaped_gallery_media_months` alike.
			MediaCache::GROUP . '_',

			/*
			 * The Ready Patterns manifest and its negative-cache twin. Both are
			 * derived from a remote catalogue and refetch on demand, so they are
			 * cache in the strict sense this list means — and unlike the reference
			 * implementation's JSON file in `wp-content/uploads`, a transient is
			 * something this button can actually reach.
			 */
			'shaped_gallery_patterns_',

			// The dashboard's changelog: WordPress.org's copy, refetched on the next
			// open, so clearing it shows a just-published release's notes at once.
			\ShapedPlugin\ShapedGallery\Admin\Changelog::TRANSIENT,
		);
	}

	/**
	 * Clear Gallery Cache: delete the plugin's own cached gallery data, in one batch.
	 *
	 * Two halves, and the order is the design:
	 *
	 * 1. **Bump the media version first.** That is what actually invalidates the browse
	 *    cache — its keys embed {@see MediaCache::version()}, so a bump makes every
	 *    prior entry unreachable in the object cache AND the options table at once,
	 *    however many rows are still sitting there and whether or not this request
	 *    manages to delete them all. Deleting the rows is space reclamation on top of
	 *    an invalidation that has already happened.
	 * 2. **Then delete rows, bounded.** A site with a day of browsing behind it can hold
	 *    thousands, and a single-shot delete is a gateway timeout AND a half-emptied
	 *    cache with no record of where it stopped — so this stops at `$max_rows` and
	 *    reports `remaining`, and the panel calls
	 *    again until it is false.
	 *
	 * `delete_transient()` per row rather than one multi-table `DELETE`: it is the API
	 * that knows about both storage layers, so the same call works on a site with a
	 * persistent object cache, where the rows this query looks for do not exist at all.
	 * That is also why an object-cache site is not a failure here — step 1 has already
	 * invalidated everything, and `flush_group()` clears the group outright where the
	 * drop-in supports it.
	 *
	 * Safe to press at any time BECAUSE every entry is derived: a render re-stashes its
	 * context, `media_months()` re-runs its query, the browse cache refills on the next
	 * fetch. Nothing here is a source of truth.
	 *
	 * @param int $max_rows Most transient rows to delete in this call.
	 * @return array{deleted:int,remaining:bool} Rows deleted, and whether more are left.
	 */
	public static function flush( int $max_rows = 300 ): array {
		global $wpdb;

		$max_rows = max( 1, $max_rows );

		// Step 1 — the invalidation. Unconditional, and cheap: one option write.
		MediaCache::bump();

		if ( function_exists( 'wp_cache_supports' ) && wp_cache_supports( 'flush_group' ) ) {
			wp_cache_flush_group( MediaCache::GROUP );
		}

		/*
		 * The month buckets by name, not by the sweep below — even though the sweep's
		 * `shaped_gallery_media_` prefix would match them. They are the one cleared entry
		 * that is NOT version-keyed, so on a site with a persistent object cache, where
		 * the sweep's SELECT finds no rows at all because transients never reach the
		 * options table, this call is the only thing that clears them. It is counted as
		 * invalidation rather than as a reclaimed row, which is why it does not appear
		 * in `deleted`.
		 */
		delete_transient( MediaCache::MONTHS_TRANSIENT );

		/**
		 * Fires after the plugin's caches have been invalidated and before any row is
		 * reclaimed, so an add-on can drop a derived cache of its own in the same click.
		 *
		 * @since 1.0.0
		 */
		do_action( 'shaped_gallery_flush_cache' );

		// Step 2 — reclaim the rows. `$prefix` values are class constants, never input,
		// and each is still bound through prepare() as a LIKE value.
		$deleted   = 0;
		$remaining = false;

		foreach ( self::flushable_prefixes() as $prefix ) {
			$budget = $max_rows - $deleted;

			/*
			 * `LIMIT $budget + 1` — one row over the budget, so a full page reports "more
			 * remains" without a second COUNT query.
			 *
			 * The +1 is also what makes an exhausted budget correct rather than merely
			 * safe: with `$budget` at 0 this becomes a `LIMIT 1` existence probe that
			 * deletes nothing, so a batch which happens to empty the cache exactly does
			 * not claim work it does not have and send the panel round again. Answering
			 * "probably" there was the first version's bug.
			 */
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Lists the rows about to be deleted, so it must read the live table; a cached answer would delete nothing or the wrong rows.
			$names = $wpdb->get_col(
				$wpdb->prepare(
					"SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s LIMIT %d",
					$wpdb->esc_like( '_transient_' . $prefix ) . '%',
					$budget + 1
				)
			);

			if ( count( $names ) > $budget ) {
				array_pop( $names );
				$remaining = true;
			}

			foreach ( $names as $name ) {
				// Back to the transient's own name: delete_transient() owns both layers.
				delete_transient( substr( (string) $name, strlen( '_transient_' ) ) );
				++$deleted;
			}
		}

		return array(
			'deleted'   => $deleted,
			'remaining' => $remaining,
		);
	}
}
