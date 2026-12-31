<?php
/**
 * The password gate for a gallery whose Visibility mode is "Password".
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Frontend;

use ShapedPlugin\ShapedGallery\Core\ContentQuery;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Owns everything about the per-gallery password: the challenge form, the unlock
 * cookie, and the one hook that can actually issue it.
 *
 * ## Why this is a hooked subsystem and not four lines in the renderer
 *
 * It used to live inside `Gallery::render()`, which runs during `the_content` —
 * long after the response headers have gone out. `setcookie()` there is a no-op
 * plus a "headers already sent" warning, so the visitor's correct password was
 * accepted for exactly one paint and then forgotten on the next request. A cookie
 * has to be written before ANY output, which on the front end means
 * `template_redirect`; that is the whole reason this class exists.
 *
 * ## How the handler knows the password without rendering anything
 *
 * At `template_redirect` no block has been parsed yet, so the correct password —
 * a block attribute buried in some post's content — is not reachable. Rather than
 * re-parse the queried post (which would miss widgets, template parts and
 * shortcodes), {@see challenge()} stashes the gallery's UNLOCK TOKEN in a
 * transient the moment it draws the form, and the handler verifies against that.
 *
 * The token is a keyed hash, never the password, and the client only ever sends
 * back an opaque key. That is the same "server-owned render context, opaque id"
 * shape `LayoutRenderer` already uses for its Ajax pagination `ctx` transient —
 * the client cannot widen what it is allowed to unlock, only name a gallery.
 *
 * ## What a visitor's cookie is worth
 *
 * `wp_hash()` of the key + password, so it is bound to this site's salts and to
 * this gallery: it cannot be replayed on another site, cannot be replayed against
 * another gallery, and cannot be reversed into the password. It replaces an
 * unsalted `md5( $password )` that was all three of those things.
 *
 * ## Deliberately no nonce
 *
 * This form is a credential prompt, not a state-changing action on the visitor's
 * behalf, and WordPress core's own post-password form carries no nonce either. A
 * nonce on a front-end form is also actively harmful on a page-cached site: the
 * cached token goes stale and the correct password starts being rejected. The
 * real threat is blind guessing, which a nonce does nothing about — see
 * {@see throttled()} for what does.
 *
 * ## Why the password does not stay in post_content
 *
 * It used to: `visibility.password` was a plain block attribute, so it sat in
 * `post_content` in cleartext — every past password preserved forever in the
 * post's revision history (the CPT supports revisions), and shipped in the clear
 * in a WXR export. {@see migrate_on_save()} closes that: on every save of a post
 * containing this block, it computes the SAME unlock token {@see token()} always
 * derives, stores it under a dedicated option keyed by the block's `uniqueId`,
 * and blanks the password attribute before the content reaches the database — so
 * the row `wp_save_post_revision()` snapshots for the NEXT edit already has
 * nothing in it. {@see credentials()} then prefers that stored token over
 * anything still inline, which is what lets a gallery saved before this fix keep
 * working unmigrated until its post is next saved: `migrate_on_save()` runs on
 * every save, not only on an explicit password change.
 *
 * `wp_insert_post_data` rather than `save_post`: it fires BEFORE the row is
 * written, which is what lets it stop the password from ever landing in the
 * database rather than scrubbing it after the fact — including for the very
 * first save, and including revisions (which snapshot the CURRENT row, so
 * stripping happens before any revision of this content can be taken).
 *
 * A revision row only ever has its password blanked, never written to the
 * verifier. An autosave is one — and so is the Preview of a published post, which
 * saves an autosave to render — and neither is the author's decision to change
 * the password: writing there put a password still being typed live on the page
 * before Update was pressed. The verifier moves when the post itself is saved.
 *
 * A block with no `uniqueId` — content saved before that attribute existed — is
 * left untouched: there is no stable name to hang a verifier option on, and the
 * block editor assigns one on the next open regardless. It migrates then.
 *
 * ## A copy has a password of its own
 *
 * The token is bound to the key it was derived with, and the password itself is
 * kept nowhere, so a copy under a NEW `uniqueId` cannot have its token derived
 * again. ShapedGallery Pro gives such a copy (a duplicate, or a page gallery copied
 * into an album) a verifier of its own that records the key its token was derived
 * with: `{ bind, token }` rather than a plain string. {@see verifier()} reads both
 * shapes, exactly as Pro's does, so a copy made in Pro keeps its password here —
 * opening with the original's password, under its own cookie, token stash and
 * throttle.
 *
 * A verifier row this build cannot read is a lock nobody can open, never an open
 * gallery ({@see credentials()}). The shape is Pro's to extend and a site moves
 * between the builds with no migration (§1b): before this class read `{ bind,
 * token }`, every such copy fell through to its blanked inline password and
 * rendered to everyone. An unknown shape failing OPEN is the one answer that turns
 * a format change into a published password gallery.
 *
 * ## Only the gallery's own editors may change its password
 *
 * The verifier is keyed by `uniqueId` alone, and that id is no secret: the form
 * prints it, and so does the gallery's markup. Without a check, anyone able to save
 * a draft — a Contributor — could put a gallery block with someone else's id and a
 * password of their own into it, and the protected gallery would open with theirs
 * and no longer with its own. So the first save allowed to write a verifier records
 * its post as the owner, and later writes need a user who can edit that post
 * ({@see claim()}). A refused save still blanks the password, so it is never
 * stored in the clear, and the block is left behind the existing gate. The rule
 * and the owner rows are ShapedGallery Pro's too, so it holds whichever build runs.
 */
final class GalleryPassword {

	/**
	 * Option name prefix for a gallery's stored unlock-token verifier.
	 *
	 * One row per password-protected gallery block, keyed by its `uniqueId`. Not a
	 * transient: unlike the token cache in {@see challenge()}, this is the
	 * authoritative record once a gallery has been migrated off an inline
	 * password, and must outlive any transient's TTL. Cleaned up on uninstall
	 * only, alongside the transient prefixes it lives next to.
	 *
	 * @var string
	 */
	private const VERIFIER_PREFIX = 'shaped_gallery_pwdv_';

	/**
	 * Option-name prefix for the post that owns a gallery's verifier.
	 *
	 * Kept apart from the verifier row so that row's shape, which ShapedGallery Pro
	 * reads and writes too, never changes. See {@see claim()}.
	 *
	 * @since 1.2.4
	 *
	 * @var string
	 */
	private const OWNER_PREFIX = 'shaped_gallery_pwdo_';

	/**
	 * Option-name prefix for a password an autosave caught but did not put live.
	 *
	 * An autosave never writes the verifier ({@see saved_post()}), yet it blanks the
	 * password it carries like any save. Restoring that autosave to its post would
	 * then publish a Password-mode gallery with no password and no verifier — public,
	 * with nothing in the editor to show it. The autosave's would-be verifier waits
	 * here instead, keyed by the post it belongs to and the gallery, until a save of
	 * THAT post finds the gallery still has no verifier ({@see promote_pending()}).
	 * Never the password itself: the same salted token a verifier holds.
	 *
	 * @since 1.2.4
	 *
	 * @var string
	 */
	private const PENDING_PREFIX = 'shaped_gallery_pwdp_';

	/**
	 * Password input name.
	 *
	 * @var string
	 */
	public const FIELD = 'shaped_gallery_password';

	/**
	 * Hidden input naming WHICH gallery is being unlocked.
	 *
	 * @var string
	 */
	public const ID_FIELD = 'shaped_gallery_pwd_id';

	/**
	 * Query arg carrying "that password was wrong" across the redirect.
	 *
	 * @var string
	 */
	public const ERROR_ARG = 'shaped-gallery-locked';

	/**
	 * Unlock-cookie name prefix.
	 *
	 * @var string
	 */
	private const COOKIE_PREFIX = 'shaped_gallery_pwd_';

	/**
	 * Token-transient name prefix.
	 *
	 * @var string
	 */
	private const TOKEN_PREFIX = 'shaped_gallery_pwd_';

	/**
	 * Failure-counter transient name prefix.
	 *
	 * @var string
	 */
	private const THROTTLE_PREFIX = 'shaped_gallery_pwd_try_';

	/**
	 * How long a stashed unlock token stays valid.
	 *
	 * Long, and refreshed by every render, because it is not a secret with a
	 * lifetime of its own — it is a lookup the submit handler needs to exist for as
	 * long as a visitor might sit on the form.
	 *
	 * @var int
	 */
	private const TOKEN_TTL = MONTH_IN_SECONDS;

	/**
	 * How long an unlock cookie lasts.
	 *
	 * @var int
	 */
	private const COOKIE_TTL = DAY_IN_SECONDS;

	/**
	 * Failed attempts, per gallery per address, before submissions are ignored.
	 *
	 * @var int
	 */
	private const MAX_ATTEMPTS = 20;

	/**
	 * Window the failure counter is measured over.
	 *
	 * @var int
	 */
	private const THROTTLE_TTL = 15 * MINUTE_IN_SECONDS;

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		// Before anything else on the hook, so no other callback has started output.
		add_action( 'template_redirect', array( $this, 'no_cache_for_cookie_holders' ), 0 );
		add_action( 'template_redirect', array( $this, 'handle_submission' ) );
		// No post_type gate: the block name in the serialized markup is what
		// self::migrate_on_save() actually keys on, and it bails on the very first
		// strpos() for every save that does not contain one.
		add_filter( 'wp_insert_post_data', array( __CLASS__, 'migrate_on_save' ), 10, 2 );
	}

	/**
	 * Whether this gallery is locked, and what to render instead if it is.
	 *
	 * Returns `null` when the gallery should render normally — it is not password
	 * protected, has no password set, or this visitor already holds a valid unlock
	 * cookie. Otherwise it returns the challenge form.
	 *
	 * Side effect, and the point of doing this here: the gallery's unlock token is
	 * refreshed in a transient, so {@see handle_submission()} can verify a
	 * submission for this gallery without any access to its attributes.
	 *
	 * @param array<string,mixed> $attrs Normalized block attributes.
	 * @return string|null Challenge markup, or null when the gallery may render.
	 */
	public static function challenge( array $attrs ): ?string {
		$credentials = self::credentials( $attrs );

		if ( null === $credentials ) {
			return null;
		}

		list( $key, $token ) = $credentials;

		/*
		 * Read before writing. `set_transient()` rewrites the timeout row on every
		 * call, so an unconditional write here would be a database write per page
		 * view on any site without a persistent object cache.
		 */
		$stored = get_transient( self::TOKEN_PREFIX . $key );
		if ( ! is_string( $stored ) || ! hash_equals( $token, $stored ) ) {
			set_transient( self::TOKEN_PREFIX . $key, $token, self::TOKEN_TTL );
		}

		if ( self::unlocked( $key, $token ) ) {
			return null;
		}

		return self::form( $key, self::has_error( $key ) );
	}

	/**
	 * Whether this gallery is still locked for the current request.
	 *
	 * The read-only half of {@see challenge()}: same verdict, no markup and no
	 * transient write. That is what makes it usable from a render path that has
	 * nothing to draw and no business refreshing a token — the public
	 * `/gallery-page` REST route, reached through
	 * {@see \ShapedPlugin\ShapedGallery\Frontend\GalleryVisibility::blocked_by()}.
	 *
	 * The unlock cookie rides on a REST request like any other, so asking here gets
	 * the same answer `the_content` would have given the same visitor.
	 *
	 * @param array<string,mixed> $attrs Normalized block attributes.
	 * @return bool
	 */
	public static function is_locked( array $attrs ): bool {
		$credentials = self::credentials( $attrs );

		if ( null === $credentials ) {
			return false;
		}

		list( $key, $token ) = $credentials;

		return ! self::unlocked( $key, $token );
	}

	/**
	 * Whether this gallery has a password gate at all, whoever is asking.
	 *
	 * The question an editor screen asks — "will visitors meet a password?" — where
	 * {@see is_locked()} answers for this request, which an administrator holding
	 * the unlock cookie would get wrong. ShapedGallery Pro's method (§26).
	 *
	 * @since 1.2.4
	 *
	 * @param array<string,mixed> $attrs Normalized block attributes.
	 * @return bool
	 */
	public static function is_protected( array $attrs ): bool {
		return null !== self::credentials( $attrs );
	}

	/**
	 * The gallery key and expected unlock token, or null when there is no gate.
	 *
	 * Extracted so {@see challenge()} and {@see is_locked()} cannot come to disagree
	 * about what "this gallery is protected" means — the two conditions below are the
	 * whole definition, and a second copy of them is how a gate ends up open on one
	 * path and closed on another.
	 *
	 * Null covers both non-cases: the mode is not Password, or it is but no password
	 * has been set. The second is not a locked gallery, it is an unfinished setting —
	 * locking everyone out of it would be a worse answer than rendering, because
	 * nobody could ever supply the empty string.
	 *
	 * The token itself is read from the migrated verifier option when one exists —
	 * {@see migrate_on_save()} writes it and blanks the inline password at the same
	 * time, so a migrated gallery never has both. A gallery not yet migrated (saved
	 * before this fix, or with no `uniqueId` to key an option by) still carries its
	 * password inline, and the token is derived from it exactly as it always was.
	 *
	 * A verifier row that exists but is no shape {@see verifier()} reads answers with
	 * an EMPTY token: a gate nobody can open. {@see unlocked()} never matches it, since
	 * an empty cookie is no cookie and a non-empty one cannot equal it, and
	 * {@see unlock()} refuses an empty stash outright. Falling through to the inline
	 * password instead is what published Pro's copies: theirs is blank, migrated
	 * before the copy was made, so the gallery read as unprotected.
	 *
	 * @param array<string,mixed> $attrs Normalized block attributes.
	 * @return array{0:string,1:string}|null Gallery key and unlock token.
	 */
	private static function credentials( array $attrs ): ?array {
		$visibility = $attrs['advanced']['visibility'] ?? array();

		if ( 'password' !== ( $visibility['mode'] ?? 'public' ) ) {
			return null;
		}

		$unique = sanitize_html_class( (string) ( $attrs['uniqueId'] ?? '' ) );

		if ( '' !== $unique ) {
			$verifier = self::verifier( $unique );
			if ( null !== $verifier ) {
				return array( $unique, $verifier['token'] );
			}

			// Second read is the options cache's, not the database's.
			if ( false !== get_option( self::verifier_option( $unique ) ) ) {
				return array( $unique, '' );
			}
		}

		$password = (string) ( $visibility['password'] ?? '' );
		if ( '' === $password ) {
			return null;
		}

		$key = '' !== $unique ? $unique : self::legacy_key( $password );

		return array( $key, self::token( $key, $password ) );
	}

	/**
	 * Verify a submitted password and issue the unlock cookie.
	 *
	 * Runs on `template_redirect` — before a single byte of the response body — so
	 * the cookie can actually be set, and always ends in a redirect so a refresh
	 * never re-posts the password.
	 *
	 * Deliberately thin: it reads the request, hands the decision to
	 * {@see unlock()} and performs the two side effects. Everything that decides
	 * anything lives in that method, which is testable precisely because this one
	 * ends in `exit`.
	 *
	 * @return void
	 */
	public function handle_submission(): void {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) : '';
		if ( 'POST' !== strtoupper( $method ) ) {
			return;
		}

		// phpcs:disable WordPress.Security.NonceVerification.Missing -- A credential prompt, not an action taken on the visitor's behalf; see the class doc-block.
		if ( ! isset( $_POST[ self::ID_FIELD ], $_POST[ self::FIELD ] ) ) {
			return;
		}

		$key = sanitize_html_class( (string) wp_unslash( $_POST[ self::ID_FIELD ] ) );
		// The raw value on purpose: unlock() unslashes it and runs the SAME sanitize_text_field() the stored password went through, in one place. Doing either here would run it twice.
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.MissingUnslash, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Handled inside unlock(); see its doc-block.
		$token = self::unlock( $key, $_POST[ self::FIELD ] );
		// phpcs:enable WordPress.Security.NonceVerification.Missing

		if ( '' === $key ) {
			return;
		}

		if ( null !== $token ) {
			self::set_cookie( $key, $token );
		}

		wp_safe_redirect( self::redirect_url( $key, null !== $token ) );
		exit;
	}

	/**
	 * Decide whether a submitted password opens a gallery.
	 *
	 * Returns the unlock token on success and `null` on every failure — a wrong
	 * password, an unknown gallery, or an address that has been guessing.
	 *
	 * The raw POST value is taken rather than a cleaned one so the unslashing
	 * happens exactly once, here, next to the comparison it has to agree with.
	 *
	 * @param string $key           Gallery key, already class-sanitized.
	 * @param mixed  $raw_password  Submitted password, straight off `$_POST`.
	 * @return string|null Unlock token, or null when the gallery stays locked.
	 */
	public static function unlock( string $key, $raw_password ): ?string {
		if ( '' === $key ) {
			return null;
		}

		$stored = get_transient( self::TOKEN_PREFIX . $key );
		if ( ! is_string( $stored ) || '' === $stored ) {
			return null;
		}

		if ( self::throttled( $key ) ) {
			return null;
		}

		/*
		 * Unslashed, then put through the SAME transform the stored password went
		 * through in `GalleryOptions::normalize_advanced()`. Both sides must agree on
		 * what the password IS, or an author whose password contains markup or a
		 * double space would set one nobody — including them — could ever type.
		 */
		$submitted = sanitize_text_field( (string) wp_unslash( $raw_password ) );

		// A copy's token was derived with the key of the gallery it was copied from.
		$verifier = self::verifier( $key );
		$bind     = null !== $verifier ? $verifier['bind'] : $key;

		if ( hash_equals( $stored, self::token( $bind, $submitted ) ) ) {
			self::clear_attempts( $key );

			return $stored;
		}

		self::record_attempt( $key );

		return null;
	}

	/**
	 * Whether the visitor already holds a valid unlock cookie for this gallery.
	 *
	 * @param string $key   Gallery key.
	 * @param string $token Expected unlock token.
	 * @return bool
	 */
	private static function unlocked( string $key, string $token ): bool {
		$name = self::COOKIE_PREFIX . $key;

		if ( empty( $_COOKIE[ $name ] ) ) {
			return false;
		}

		if ( ! hash_equals( $token, (string) wp_unslash( $_COOKIE[ $name ] ) ) ) {
			return false;
		}

		self::no_page_cache();

		return true;
	}

	/**
	 * Keep THIS response out of page caches: it shows a password gallery's photos.
	 *
	 * Page caches skip a visitor holding core's `wp-postpass_` cookie, or a login
	 * cookie, and know nothing of this plugin's unlock cookie — so without this the
	 * first unlocked visitor's page, or an album tile drawn open for them, is stored
	 * and served to everyone after. Asked here, the one place every path decides
	 * "this visitor holds the cookie" ({@see challenge()}, {@see is_locked()}, and so
	 * the album tiles and the open view). The locked render is the form, the same for
	 * every visitor, and stays cacheable.
	 *
	 * `DONOTCACHEPAGE` is the convention WP Rocket, W3 Total Cache, WP Super Cache and
	 * others read; LiteSpeed reads its own action; the headers cover a proxy or CDN in
	 * front, when they can still be sent. On the front end they usually cannot by now —
	 * a classic theme has printed its header before the content renders — which is why
	 * {@see no_cache_for_cookie_holders()} has already sent them.
	 *
	 * @since 1.2.4
	 *
	 * @return void
	 */
	private static function no_page_cache(): void {
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}

		do_action( 'litespeed_control_set_nocache', 'shaped-gallery: unlocked password gallery' );

		if ( ! headers_sent() ) {
			nocache_headers();
		}
	}

	/**
	 * Send no-cache headers, before the page starts, to a visitor holding an unlock
	 * cookie.
	 *
	 * A proxy or CDN in front of the site caches by the headers it is given, and the
	 * ones {@see no_page_cache()} sends from inside the render are lost on a classic
	 * theme, whose header has already gone out — so the first unlocked visitor's page
	 * could be stored and served to everyone after. Whether a gallery on this page is
	 * open to them is not known until it renders, so any unlock cookie is enough: the
	 * cost is only that this visitor's own pages are not cached, for the day the cookie
	 * lasts. The page caches inside WordPress decide when the page is finished, and
	 * {@see no_page_cache()} still tells them.
	 *
	 * @since 1.2.4
	 *
	 * @return void
	 */
	public function no_cache_for_cookie_holders(): void {
		if ( self::holds_unlock_cookie() && ! headers_sent() ) {
			nocache_headers();
		}
	}

	/**
	 * Whether the request carries any gallery's unlock cookie.
	 *
	 * @since 1.2.4
	 *
	 * @return bool
	 */
	private static function holds_unlock_cookie(): bool {
		foreach ( $_COOKIE as $name => $value ) {
			if ( 0 === strpos( (string) $name, self::COOKIE_PREFIX ) && is_string( $value ) && '' !== $value ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Issue the unlock cookie.
	 *
	 * `HttpOnly` because no script has any business reading it, `Secure` on HTTPS,
	 * and `SameSite=Lax` so it still arrives when the visitor follows a link to the
	 * page from elsewhere. `$_COOKIE` is seeded as well so anything later in THIS
	 * request already sees the gallery as unlocked.
	 *
	 * @param string $key   Gallery key.
	 * @param string $token Unlock token.
	 * @return void
	 */
	private static function set_cookie( string $key, string $token ): void {
		$name = self::COOKIE_PREFIX . $key;

		setcookie(
			$name,
			$token,
			array(
				'expires'  => time() + self::COOKIE_TTL,
				'path'     => defined( 'COOKIEPATH' ) ? COOKIEPATH : '/',
				'domain'   => defined( 'COOKIE_DOMAIN' ) ? COOKIE_DOMAIN : '',
				'secure'   => is_ssl(),
				'httponly' => true,
				'samesite' => 'Lax',
			)
		);

		$_COOKIE[ $name ] = $token;
	}

	/**
	 * The stable id for a gallery with no `uniqueId` to key anything by.
	 *
	 * A gallery saved before that attribute existed has none, and two such
	 * galleries must not share one cookie, so the id is derived from the password
	 * itself through `wp_hash()` — stable across requests, distinct per password,
	 * and not reversible. Used only pre-migration: {@see migrate_on_save()} never
	 * writes a verifier for a block with no `uniqueId`, so such a gallery keeps
	 * using this path (and its password stays inline) until the block editor
	 * assigns one on its next save.
	 *
	 * @param string $password Stored password.
	 * @return string
	 */
	private static function legacy_key( string $password ): string {
		return 'k' . substr( wp_hash( 'shaped-gallery-pwd-key|' . $password ), 0, 16 );
	}

	/**
	 * The option name a gallery's migrated verifier is stored under.
	 *
	 * @param string $unique Gallery `uniqueId`, already class-sanitized.
	 * @return string
	 */
	private static function verifier_option( string $unique ): string {
		return self::VERIFIER_PREFIX . $unique;
	}

	/**
	 * A gallery's stored verifier: its token and the key that token was derived
	 * with.
	 *
	 * Two shapes. A plain string is a token bound to the gallery's own id, as
	 * {@see migrate_block()} writes it. `{ bind, token }` is a copy's, written by
	 * ShapedGallery Pro's `carry_password()`, bound to the id of the gallery it was
	 * copied from. Anything else is no verifier — which {@see credentials()} turns
	 * into a closed gate, not an open one. Pro's method, token for token.
	 *
	 * @since 1.2.4
	 *
	 * @param string $unique Gallery `uniqueId`, already class-sanitized.
	 * @return array{bind:string,token:string}|null
	 */
	private static function verifier( string $unique ): ?array {
		$stored = get_option( self::verifier_option( $unique ) );

		if ( is_string( $stored ) && '' !== $stored ) {
			return array(
				'bind'  => $unique,
				'token' => $stored,
			);
		}

		if ( is_array( $stored ) && is_string( $stored['token'] ?? null ) && '' !== $stored['token'] ) {
			$bind = sanitize_html_class( (string) ( $stored['bind'] ?? '' ) );

			return '' !== $bind
				? array(
					'bind'  => $bind,
					'token' => $stored['token'],
				)
				: null;
		}

		return null;
	}

	/**
	 * Give a copy of a gallery the original's password, under its own id.
	 *
	 * For a copy that has just taken a new `uniqueId` (a duplicate): without a
	 * verifier of its own, a copy whose password had been migrated would have none at
	 * all, which renders it to everyone. Nothing to carry — a gallery with no
	 * password, or one whose password is still inline and migrates with the copy's
	 * save — writes nothing. ShapedGallery Pro's method, token for token.
	 *
	 * A verifier row this build cannot read is copied as it stands. The original
	 * answers such a row with a gate nobody opens ({@see credentials()}); treating it
	 * as "no password" instead left the copy, under its new id, with no row at all —
	 * open to everyone while the original stayed locked.
	 *
	 * @since 1.2.4
	 *
	 * @param string $from The original's `uniqueId`.
	 * @param string $to   The copy's `uniqueId`.
	 * @return bool Whether a verifier was written.
	 */
	public static function carry_password( string $from, string $to ): bool {
		$from = sanitize_html_class( $from );
		$to   = sanitize_html_class( $to );
		if ( '' === $from || '' === $to || $from === $to ) {
			return false;
		}

		$verifier = self::verifier( $from );
		if ( null === $verifier ) {
			// Second read is the options cache's, not the database's.
			$stored = get_option( self::verifier_option( $from ) );
			return false !== $stored && update_option( self::verifier_option( $to ), $stored, false );
		}

		return update_option( self::verifier_option( $to ), $verifier, false );
	}

	/**
	 * Move a gallery's password out of `post_content` and into a verifier option.
	 *
	 * Hooked to `wp_insert_post_data`, which fires for every post insert or update
	 * — new content, an edit, a revision snapshot, an autosave — of any post type.
	 * No post_type check: the strpos() below is the actual gate, and it is cheaper
	 * than asking what post type this is for the overwhelming majority of saves
	 * that never mention this block at all.
	 *
	 * `$data['post_content']` arrives SLASHED (WordPress inserts it straight into
	 * the query otherwise), so it is unslashed before {@see parse_blocks()} and
	 * re-slashed on the way back out — the same convention every other filter on
	 * this hook follows.
	 *
	 * A revision or autosave is blanked, and its password held back as pending for
	 * its post ({@see saved_post()}, {@see PENDING_PREFIX}).
	 *
	 * @param array<string,mixed> $data    Slashed post data about to be saved.
	 * @param array<string,mixed> $postarr The post array given to `wp_insert_post()`:
	 *                                     its `ID` names the post being saved.
	 * @return array<string,mixed>
	 */
	public static function migrate_on_save( array $data, array $postarr = array() ): array {
		if ( ! isset( $data['post_content'] ) || false === strpos( (string) $data['post_content'], 'wp:shaped-gallery/gallery' ) ) {
			return $data;
		}

		$blocks      = parse_blocks( wp_unslash( (string) $data['post_content'] ) );
		$changed     = false;
		$post_id     = self::saved_post( $data, $postarr );
		$revision_of = null === $post_id ? (int) ( $data['post_parent'] ?? 0 ) : 0;

		self::migrate_blocks( $blocks, $changed, $post_id, $revision_of );

		if ( $changed ) {
			$data['post_content'] = wp_slash( serialize_blocks( $blocks ) );
		}

		return $data;
	}

	/**
	 * Walk a parsed block tree and migrate every gallery block found, at any
	 * depth — a gallery can sit inside Columns, Group, or any other container.
	 *
	 * @param array<int,array<string,mixed>> $blocks      Parsed blocks, by reference.
	 * @param bool                           $changed     Set true if anything was migrated.
	 * @param int|null                       $post_id     Post being saved, 0 for a new one, null for
	 *                                                    a revision (blank, never write).
	 * @param int                            $revision_of A revision's post, 0 otherwise.
	 * @return void
	 */
	private static function migrate_blocks( array &$blocks, bool &$changed, ?int $post_id, int $revision_of ): void {
		foreach ( $blocks as &$block ) {
			if ( 'shaped-gallery/gallery' === ( $block['blockName'] ?? '' ) ) {
				self::migrate_block( $block, $changed, $post_id, $revision_of );
			}

			if ( ! empty( $block['innerBlocks'] ) ) {
				self::migrate_blocks( $block['innerBlocks'], $changed, $post_id, $revision_of );
			}
		}
	}

	/**
	 * Migrate one gallery block: store its verifier, blank its password.
	 *
	 * A no-op for every case that is not "Password mode with a non-empty password
	 * and a `uniqueId` to key the verifier by" — public/private galleries, an
	 * unfinished Password setting with nothing typed yet, and the no-`uniqueId`
	 * edge case {@see legacy_key()} exists for are all left exactly as written.
	 *
	 * The password is blanked whether or not the verifier may be written — a
	 * revision never writes it, and {@see claim()} may refuse — so it is never
	 * stored in the clear, and the block stays behind the gate already there.
	 *
	 * A revision's password is held back as pending for its post instead, and a save
	 * of that post with nothing typed promotes it ({@see promote_pending()}).
	 *
	 * @param array<string,mixed> $block       Parsed block, by reference.
	 * @param bool                $changed     Set true if this block was migrated.
	 * @param int|null            $post_id     Post being saved, 0 for a new one, null for a revision.
	 * @param int                 $revision_of A revision's post, 0 otherwise.
	 * @return void
	 */
	private static function migrate_block( array &$block, bool &$changed, ?int $post_id, int $revision_of ): void {
		$visibility = $block['attrs']['advanced']['visibility'] ?? null;

		if ( ! is_array( $visibility ) || 'password' !== ( $visibility['mode'] ?? '' ) ) {
			return;
		}

		$unique   = sanitize_html_class( (string) ( $block['attrs']['uniqueId'] ?? '' ) );
		$password = (string) ( $visibility['password'] ?? '' );

		if ( '' === $password ) {
			if ( '' !== $unique && null !== $post_id && $post_id > 0 ) {
				self::promote_pending( $unique, $post_id );
			}
			return;
		}

		if ( '' === $unique ) {
			return;
		}

		if ( null === $post_id ) {
			if ( $revision_of > 0 ) {
				update_option( self::pending_option( $revision_of, $unique ), self::token( $unique, $password ), false );
			}
		} elseif ( self::claim( $unique, $post_id ) ) {
			update_option( self::verifier_option( $unique ), self::token( $unique, $password ), false );
			if ( $post_id > 0 ) {
				delete_option( self::pending_option( $post_id, $unique ) );
			}
		}

		$block['attrs']['advanced']['visibility']['password'] = '';
		$changed = true;
	}

	/**
	 * Put an autosave's held-back password live, when its post is saved with none.
	 *
	 * Restoring an autosave — the editor's "restore the backup", or core's revision
	 * restore — saves the post with the autosave's content, whose password was
	 * blanked. For a gallery with no verifier yet (one the author was adding when the
	 * session ended), the pending token is the password that content was saved with.
	 * One that already has a verifier keeps it: an empty field means "unchanged"
	 * there, so the pending row is dropped instead. The usual {@see claim()} applies,
	 * and a pending row is only ever this post's own, so another post cannot put it
	 * live.
	 *
	 * @since 1.2.4
	 *
	 * @param string $unique  Gallery `uniqueId`, already class-sanitized.
	 * @param int    $post_id Post being saved.
	 * @return void
	 */
	private static function promote_pending( string $unique, int $post_id ): void {
		$option  = self::pending_option( $post_id, $unique );
		$pending = get_option( $option );
		if ( false === $pending ) {
			return;
		}

		delete_option( $option );

		if ( ! is_string( $pending ) || '' === $pending || false !== get_option( self::verifier_option( $unique ) ) ) {
			return;
		}

		if ( self::claim( $unique, $post_id ) ) {
			update_option( self::verifier_option( $unique ), $pending, false );
		}
	}

	/**
	 * Option name of a post's pending password for one gallery.
	 *
	 * @since 1.2.4
	 *
	 * @param int    $post_id Post the autosave belongs to.
	 * @param string $unique  Gallery `uniqueId`, already class-sanitized.
	 * @return string
	 */
	private static function pending_option( int $post_id, string $unique ): string {
		return self::PENDING_PREFIX . $post_id . '_' . $unique;
	}

	/**
	 * Whether this save may write the verifier for `$unique` — and, when it may,
	 * record its post as the verifier's owner.
	 *
	 * - **An owner on record** that still holds the id: only a user who can edit it.
	 *   Saving the owner itself is its author's own save.
	 * - **No owner** — a verifier written before owners were recorded, one whose
	 *   owner was deleted or dropped the gallery, or none at all yet: a user who can
	 *   edit every other post holding the id. A gallery already on a page, public
	 *   or locked, therefore can't be claimed by a block that copies its id; an id
	 *   no other post holds is free.
	 * - **A block widget holding the id**: a user who can edit widgets. Such a gallery
	 *   is no post's, so it never gets an owner and the post scan cannot see it; its
	 *   password stays inline, which a verifier row overrides ({@see credentials()}),
	 *   so a draft copying its id — printed in the form — took the password over.
	 *
	 * A new post (no id yet) is never recorded as an owner; its next save is. It is
	 * still checked against every holder: with no owner on record its id (0) equals
	 * the missing owner's (0), and skipping the scan on that equality let a new post
	 * created in one request (REST, an import) set any unowned gallery's password.
	 *
	 * @param string $unique  Gallery `uniqueId`, already class-sanitized.
	 * @param int    $post_id Post being saved, 0 for a new one.
	 * @return bool
	 */
	private static function claim( string $unique, int $post_id ): bool {
		$owner = (int) get_option( self::OWNER_PREFIX . $unique, 0 );

		if ( $owner > 0 && $owner !== $post_id ) {
			$post = get_post( $owner );
			if ( $post instanceof \WP_Post && self::holds( $post, $unique ) ) {
				return current_user_can( 'edit_post', $owner );
			}
		}

		if ( $owner <= 0 || $owner !== $post_id ) {
			foreach ( self::holders( $unique ) as $holder ) {
				if ( $holder !== $post_id && ! current_user_can( 'edit_post', $holder ) ) {
					return false;
				}
			}

			if ( self::in_block_widget( $unique ) && ! current_user_can( 'edit_theme_options' ) ) {
				return false;
			}
		}

		if ( $post_id > 0 && $owner !== $post_id ) {
			update_option( self::OWNER_PREFIX . $unique, $post_id, false );
		}

		return true;
	}

	/**
	 * Every saved post holding a gallery block with this id.
	 *
	 * The search is for the id as a JSON string, not the compact `"uniqueId":"…"`
	 * pair core writes: markup with a space after the colon is the same gallery to
	 * core's parser, and must not hide its post from the owner check. The quotes keep
	 * `sp-a` from matching `sp-ab`; parsing each candidate keeps a look-alike string
	 * elsewhere in a post from counting as the gallery.
	 *
	 * @since 1.2.4
	 *
	 * @param string $unique Gallery `uniqueId`, already class-sanitized.
	 * @return int[]
	 */
	private static function holders( string $unique ): array {
		$holders = array();

		foreach ( ContentQuery::holding( ContentQuery::contains( '"' . $unique . '"' ) ) as $id ) {
			$post = get_post( $id );
			if ( $post instanceof \WP_Post && self::holds( $post, $unique ) ) {
				$holders[] = $id;
			}
		}

		return $holders;
	}

	/**
	 * Whether a block widget holds a gallery block with this id, at any depth.
	 *
	 * Block widgets live in the `widget_block` option, one instance per widget with
	 * its markup under `content`, which is where the post scan of {@see holders()}
	 * cannot look. Parsed like a post, so a widget merely mentioning the id holds
	 * nothing.
	 *
	 * @since 1.2.7
	 *
	 * @param string $unique Gallery `uniqueId`, already class-sanitized.
	 * @return bool
	 */
	private static function in_block_widget( string $unique ): bool {
		$widgets = get_option( 'widget_block' );

		if ( ! is_array( $widgets ) ) {
			return false;
		}

		foreach ( $widgets as $widget ) {
			$content = is_array( $widget ) ? ( $widget['content'] ?? '' ) : '';
			if ( is_string( $content ) && str_contains( $content, '"' . $unique . '"' ) && in_array( $unique, GalleryMeta::unique_ids( $content ), true ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether a post holds a gallery block with this id, at any depth.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_Post $post   Post.
	 * @param string   $unique Gallery `uniqueId`, already class-sanitized.
	 * @return bool
	 */
	private static function holds( \WP_Post $post, string $unique ): bool {
		return in_array( $unique, GalleryMeta::unique_ids( (string) $post->post_content ), true );
	}

	/**
	 * The post a `wp_insert_post_data` save may write a verifier for: itself (0 while
	 * it is being created), or null for a revision or autosave, which writes none.
	 *
	 * Core saves an autosave as a revision of its post — on its own, and for the
	 * Preview of a published post — while the post itself keeps the password it was
	 * last updated with. Writing from there put an unsaved password live; and a
	 * revision taken by an update copies content this filter has already blanked,
	 * so it has nothing to write anyway.
	 *
	 * @since 1.2.4
	 *
	 * @param array<string,mixed> $data    Post data about to be saved.
	 * @param array<string,mixed> $postarr The post array given to `wp_insert_post()`.
	 * @return int|null
	 */
	private static function saved_post( array $data, array $postarr ): ?int {
		if ( 'revision' === ( $data['post_type'] ?? '' ) ) {
			return null;
		}

		return (int) ( $postarr['ID'] ?? 0 );
	}

	/**
	 * The unlock token for a gallery + password pair.
	 *
	 * Keyed with the site's salts, so it is worthless on any other install, and
	 * bound to the gallery key, so unlocking one gallery cannot unlock another that
	 * happens to share a password.
	 *
	 * @param string $key      Gallery key.
	 * @param string $password Password.
	 * @return string
	 */
	private static function token( string $key, string $password ): string {
		return wp_hash( 'shaped-gallery-pwd|' . $key . '|' . $password );
	}

	/**
	 * Whether the last redirect reported a wrong password for THIS gallery.
	 *
	 * Scoped by key so a page carrying two locked galleries only ever shows the
	 * error on the one that was actually submitted.
	 *
	 * @param string $key Gallery key.
	 * @return bool
	 */
	private static function has_error( string $key ): bool {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only display flag; it selects a message, nothing else.
		$flag = isset( $_GET[ self::ERROR_ARG ] ) ? sanitize_html_class( (string) wp_unslash( $_GET[ self::ERROR_ARG ] ) ) : '';

		return '' !== $flag && $flag === $key;
	}

	/**
	 * Where to send the visitor after a submission.
	 *
	 * Back to the page they were on, with the error flag added or removed, and with
	 * the gallery as the fragment so they land on it rather than at the top of a
	 * long page.
	 *
	 * @param string $key      Gallery key.
	 * @param bool   $unlocked Whether the password was correct.
	 * @return string
	 */
	private static function redirect_url( string $key, bool $unlocked ): string {
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
		$uri = remove_query_arg( self::ERROR_ARG, $uri );

		if ( ! $unlocked ) {
			$uri = add_query_arg( self::ERROR_ARG, $key, $uri );
		}

		return esc_url_raw( $uri ) . '#' . rawurlencode( $key );
	}

	/**
	 * Whether this address has failed too often on this gallery to keep guessing.
	 *
	 * The form is public and unauthenticated, so blind guessing — not CSRF — is its
	 * real exposure. `REMOTE_ADDR` only: a proxy header is attacker-controlled, and
	 * a throttle keyed on a value the attacker picks is not a throttle. Behind a
	 * reverse proxy that means one bucket for the whole proxy, which is why the cap
	 * is generous and the window short.
	 *
	 * @param string $key Gallery key.
	 * @return bool
	 */
	private static function throttled( string $key ): bool {
		return (int) get_transient( self::attempt_key( $key ) ) >= self::MAX_ATTEMPTS;
	}

	/**
	 * Count one failed attempt.
	 *
	 * @param string $key Gallery key.
	 * @return void
	 */
	private static function record_attempt( string $key ): void {
		$name = self::attempt_key( $key );

		set_transient( $name, (int) get_transient( $name ) + 1, self::THROTTLE_TTL );
	}

	/**
	 * Forget the failures for an address that has now succeeded.
	 *
	 * @param string $key Gallery key.
	 * @return void
	 */
	private static function clear_attempts( string $key ): void {
		delete_transient( self::attempt_key( $key ) );
	}

	/**
	 * Transient name for one gallery + address failure counter.
	 *
	 * Hashed rather than concatenated: a raw address in an option name would put
	 * visitor IPs in the options table in the clear.
	 *
	 * @param string $key Gallery key.
	 * @return string
	 */
	private static function attempt_key( string $key ): string {
		$address = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';

		return self::THROTTLE_PREFIX . substr( wp_hash( $key . '|' . $address ), 0, 24 );
	}

	/**
	 * The challenge form.
	 *
	 * A real `<form>` with a real `<label>` and a real submit button — no
	 * click-handler div, and operable with JavaScript off, which matters more here
	 * than anywhere else in the plugin: this is the only thing standing between the
	 * visitor and the content.
	 *
	 * The action is empty, i.e. "this URL", so the form survives whatever permalink,
	 * query string or pagination the gallery is embedded under.
	 *
	 * @param string $key   Gallery key.
	 * @param bool   $error Whether to show the wrong-password message.
	 * @return string
	 */
	private static function form( string $key, bool $error ): string {
		$field_id = $key . '-password';

		$markup = sprintf(
			'<div class="sp-shaped-gallery-password" id="%s">',
			esc_attr( $key )
		);

		$markup .= '<form class="sp-shaped-gallery-password__form" method="post" action="">';

		$markup .= sprintf(
			'<p class="sp-shaped-gallery-password__text">%s</p>',
			esc_html__( 'This gallery is password protected. Enter the password to view it.', 'easy-lightbox-wp' )
		);

		if ( $error ) {
			$markup .= sprintf(
				'<p class="sp-shaped-gallery-password__error" role="alert">%s</p>',
				esc_html__( 'That password was not correct. Please try again.', 'easy-lightbox-wp' )
			);
		}

		$markup .= sprintf(
			'<input type="hidden" name="%s" value="%s" />',
			esc_attr( self::ID_FIELD ),
			esc_attr( $key )
		);

		$markup .= sprintf(
			'<label class="sp-shaped-gallery-password__label" for="%s">%s</label>',
			esc_attr( $field_id ),
			esc_html__( 'Password', 'easy-lightbox-wp' )
		);

		$markup .= sprintf(
			'<input class="sp-shaped-gallery-password__field" type="password" id="%s" name="%s" autocomplete="off" spellcheck="false" required />',
			esc_attr( $field_id ),
			esc_attr( self::FIELD )
		);

		$markup .= sprintf(
			'<button class="sp-shaped-gallery-password__submit" type="submit">%s</button>',
			esc_html__( 'Submit', 'easy-lightbox-wp' )
		);

		$markup .= '</form></div>';

		return $markup;
	}
}
