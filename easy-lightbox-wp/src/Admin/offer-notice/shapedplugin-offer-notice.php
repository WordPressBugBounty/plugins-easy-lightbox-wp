<?php
/**
 * ShapedPlugin offer notice loader: loads the newest copy among all ShapedPlugin plugins.
 *
 * Never change this class. Only the version in add() changes, with ShapedPlugin_Offer_Notice::VERSION.
 *
 * @package ShapedPlugin
 * @author  ShapedPlugin <support@shapedplugin.com>
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}

if ( ! class_exists( 'ShapedPlugin_Offer_Notice_Loader', false ) ) {

	/**
	 * Offer notice loader.
	 */
	final class ShapedPlugin_Offer_Notice_Loader {

		/**
		 * Class files keyed by version.
		 *
		 * @var array
		 */
		private static $versions = array();

		/**
		 * Add a copy.
		 *
		 * @param string $version Version of the copy.
		 * @param string $file    Absolute path of its class file.
		 * @return void
		 */
		public static function add( $version, $file ) {
			if ( ! isset( self::$versions[ $version ] ) ) {
				self::$versions[ $version ] = $file;
			}

			// Booted after init.
			if ( did_action( 'init' ) ) {
				self::load();
			}
		}

		/**
		 * Load the newest copy.
		 *
		 * @return void
		 */
		public static function load() {
			if ( empty( self::$versions ) || class_exists( 'ShapedPlugin_Offer_Notice', false ) ) {
				return;
			}

			uksort( self::$versions, 'version_compare' );
			require_once end( self::$versions );
		}
	}

	// Before offers register on init (priority 10).
	add_action( 'init', array( 'ShapedPlugin_Offer_Notice_Loader', 'load' ), 1 );
}

ShapedPlugin_Offer_Notice_Loader::add( '1.0.0', __DIR__ . '/class-shapedplugin-offer-notice.php' );
