<?php
/**
 * The URL of the page a visitor is looking at.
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
 * Answers "which page is this?" for markup that links or returns a visitor to it.
 *
 * One answer for every such link, so an album's covers, its "Back to album" link
 * and a password form's return address all agree, and the hardening below (no
 * protocol-relative URI, no tracking parameters, no endpoint URL) is written once.
 *
 * ShapedGallery Pro's class, token for token, for the reason {@see AlbumLink}
 * gives: the album links are built from it, and a link either build writes must
 * open the same gallery in the other. `tests/php/verify-album-link.php` diffs the
 * two whenever Pro's checkout is present. Change it in both, or in neither.
 *
 * @since 1.2.7
 */
final class PageUrl {

	/**
	 * Tracking parameters a link never carries on — besides every `utm_*` one.
	 *
	 * Campaign tags and ad-click ids belong to the visit that arrived with them. A
	 * page cache stores the HTML of whichever visit filled it, so a link that kept
	 * them would hand one visitor's tags to every later one. A fixed list of
	 * well-known names: anything else may be a site's own parameter (a language, a
	 * filter, `page_id` on plain permalinks), so it stays.
	 *
	 * @var string[]
	 */
	const TRACKING_ARGS = array( 'fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid', 'msclkid', 'twclid', 'ttclid', 'li_fat_id', 'igshid', 'yclid', 'mc_cid', 'mc_eid', '_ga', '_gl' );

	/**
	 * The page being viewed.
	 *
	 * On a page view, the current request URI — so an archive or a paged view stays
	 * where it is — less its tracking parameters. A feed, a REST response and an
	 * admin-ajax response have no page of their own (their URI is the endpoint), so
	 * they answer with the post being shown; a REST or ajax response with no post
	 * answers '', and the caller decides what that means for its link.
	 *
	 * @return string A root-relative URI on a page view, an absolute URL from a
	 *                permalink, or ''. Unescaped (escape at output).
	 */
	public static function current(): string {
		$api = self::in_api_request();
		if ( $api || ( function_exists( 'is_feed' ) && is_feed() ) ) {
			$permalink = get_permalink();
			if ( $permalink ) {
				return self::without_tracking( (string) $permalink );
			}
			if ( $api ) {
				return '';
			}
		}

		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Echoed only through esc_url()/esc_attr() by the callers.
		$uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( (string) $_SERVER['REQUEST_URI'] ) : '';

		// One leading slash, never two. `//host/…` is a protocol-relative URL, and with
		// plain permalinks WordPress serves the page whatever the path says, so a link
		// to `https://site//evil.test/?page_id=5` would otherwise turn every link built
		// from it into a link to evil.test. `esc_url()` keeps `//`.
		if ( str_starts_with( $uri, '//' ) ) {
			$uri = '/' . ltrim( $uri, '/' );
		}

		return self::without_tracking( $uri );
	}

	/**
	 * A URL from {@see self::current()} made absolute, for a value that is not read
	 * by the browser against the page — a redirect target handed to another script.
	 *
	 * The host is the site's own (never the request's `Host` header); the path is
	 * the request URI as it stands, which already carries a subdirectory install's
	 * path. The scheme is https when this request is, or when the site address is:
	 * behind a TLS proxy WordPress was not told about, `is_ssl()` reads an https
	 * visit as http, and an http target there loses the cookie's Secure flag and
	 * bounces the visitor back to https. An https visit to an http address stays
	 * https — never a downgrade.
	 *
	 * @param string $url Root-relative URI or absolute URL.
	 * @return string Absolute URL, or '' when there is nothing to make absolute.
	 */
	public static function absolute( string $url ): string {
		if ( '' === $url || null !== wp_parse_url( $url, PHP_URL_HOST ) ) {
			return $url;
		}

		if ( ! str_starts_with( $url, '/' ) ) {
			return '';
		}

		$home = wp_parse_url( home_url() );
		if ( ! is_array( $home ) || empty( $home['host'] ) ) {
			return '';
		}

		$port = isset( $home['port'] ) ? ':' . (int) $home['port'] : '';

		$scheme = is_ssl() || 'https' === strtolower( (string) ( $home['scheme'] ?? '' ) ) ? 'https' : 'http';

		return $scheme . '://' . $home['host'] . $port . $url;
	}

	/**
	 * Whether this is a REST or admin-ajax response, whose URI is an endpoint.
	 *
	 * @return bool
	 */
	private static function in_api_request(): bool {
		if ( function_exists( 'wp_is_serving_rest_request' ) ? wp_is_serving_rest_request() : ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return true;
		}

		return function_exists( 'wp_doing_ajax' ) && wp_doing_ajax();
	}

	/**
	 * A URL without its tracking parameters ({@see self::TRACKING_ARGS}, `utm_*`),
	 * every other one kept as it was.
	 *
	 * Names are read from the raw query rather than through `parse_str()`, which
	 * rewrites dots and spaces in a name — the name removed must be the one there.
	 *
	 * @param string $url URL or request URI.
	 * @return string
	 */
	private static function without_tracking( string $url ): string {
		$query = (string) wp_parse_url( $url, PHP_URL_QUERY );
		if ( '' === $query ) {
			return $url;
		}

		$drop = array();
		foreach ( explode( '&', $query ) as $pair ) {
			$name  = rawurldecode( explode( '=', $pair, 2 )[0] );
			$lower = strtolower( $name );
			if ( '' !== $name && ( 0 === strpos( $lower, 'utm_' ) || in_array( $lower, self::TRACKING_ARGS, true ) ) ) {
				$drop[] = $name;
			}
		}

		return $drop ? remove_query_arg( array_values( array_unique( $drop ) ), $url ) : $url;
	}
}
