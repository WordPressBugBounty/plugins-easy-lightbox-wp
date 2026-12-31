/**
 * Image & Video runtime — the behaviours from the Image & Video Settings panel
 * that CSS alone cannot express:
 *
 * - **Image Preloader:** reveal each tile's media once it has actually loaded, by
 *   marking the figure `.is-loaded` (the stylesheet owns the placeholder itself).
 * - **Video Play Mode → Inline:** swap a click-to-play poster for a real playing
 *   `<video>` in the tile.
 * - **Video Play Mode → Popup:** play that same player in the video popup
 *   (`./video-popup`) instead — its own player, not the lightbox.
 *
 * Everything is delegated on the gallery container and re-armed on
 * `sp-shaped-gallery:page-loaded`, so Ajax-appended tiles are covered without this
 * module knowing anything about pagination. Which behaviours apply is decided
 * SERVER-side (container modifier classes + `data-video`), so this file holds no
 * attribute defaults or feature gates of its own.
 */

import { isEmbedProvider, embedUrl } from './embeds';
import { label as videoLabel, openVideoPopup } from './video-popup';

/**
 * Media elements inside a figure that the preloader waits on.
 *
 * @type {string}
 */
const MEDIA_SELECTOR = 'img, video';

/**
 * Reveal a figure as soon as its media has loaded (or failed — a broken image
 * must not leave a placeholder shimmering forever).
 *
 * @param {HTMLElement} figure Gallery item.
 * @return {void}
 */
function watchFigure( figure ) {
	if ( figure.classList.contains( 'is-loaded' ) ) {
		return;
	}

	const media = Array.from( figure.querySelectorAll( MEDIA_SELECTOR ) );
	if ( ! media.length ) {
		figure.classList.add( 'is-loaded' );
		return;
	}

	// Already-decoded media (cached, or eager and complete before this ran).
	const ready = ( node ) =>
		'VIDEO' === node.tagName ? node.readyState >= 1 : node.complete;
	if ( media.every( ready ) ) {
		figure.classList.add( 'is-loaded' );
		return;
	}

	let pending = media.filter( ( node ) => ! ready( node ) ).length;
	const settle = () => {
		pending -= 1;
		if ( pending <= 0 ) {
			figure.classList.add( 'is-loaded' );
		}
	};

	media.forEach( ( node ) => {
		if ( ready( node ) ) {
			return;
		}
		const event = 'VIDEO' === node.tagName ? 'loadeddata' : 'load';
		node.addEventListener( event, settle, { once: true } );
		node.addEventListener( 'error', settle, { once: true } );
	} );
}

/**
 * Arm the preloader for every not-yet-revealed tile in a gallery.
 *
 * @param {HTMLElement} box Gallery container.
 * @return {void}
 */
function armPreloader( box ) {
	box.querySelectorAll( '.sp-shaped-gallery__item' ).forEach( watchFigure );
}

/**
 * Build the player element for a click-to-play tile.
 *
 * A provider embed's URL is an iframe player, so it gets an `<iframe>` (with the
 * provider's autoplay parameter when autoplay is wanted); a media file gets a
 * `<video>` seeded with the poster already on screen, so playback starts with no
 * extra request. Either way the element keeps `.sp-shaped-gallery__img`, so the
 * per-item styling (filter, opacity, radius) continues to apply in the tile.
 *
 * @param {Document}          doc      Owning document.
 * @param {string}            src      File or embed URL (`data-video-src`).
 * @param {string}            provider Provider id (`data-video-provider`).
 * @param {?HTMLImageElement} poster   The poster image being replaced, if any.
 * @param {boolean}           autoplay Whether the player starts on its own — always
 *                                     in the tile, since the click IS the intent to
 *                                     play; the gallery's AutoPlay in the popup.
 * @return {?HTMLElement} Player element, or null when an embed's URL is not a safe player.
 */
function buildPlayer( doc, src, provider, poster, autoplay = true ) {
	if ( isEmbedProvider( provider ) ) {
		const url = embedUrl( src, provider, autoplay );
		if ( ! url ) {
			return null;
		}
		const frame = doc.createElement( 'iframe' );
		frame.className = 'sp-shaped-gallery__img';
		frame.src = url;
		// The popup's own translated "Video player" (nothing under app/frontend/
		// imports @wordpress/i18n; strings ride the localized payload).
		frame.title = videoLabel( 'dialog' );
		frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
		frame.allowFullscreen = true;
		frame.setAttribute( 'frameborder', '0' );
		return frame;
	}

	const video = doc.createElement( 'video' );
	video.className = 'sp-shaped-gallery__img';
	video.src = src;
	video.controls = true;
	video.autoplay = autoplay;
	video.playsInline = true;
	if ( poster && poster.currentSrc ) {
		video.poster = poster.currentSrc;
	}
	return video;
}

/**
 * Replace a click-to-play tile's poster with a live player — once it can play.
 *
 * The swap used to happen on the click itself, and a `<video>` that has not
 * loaded yet has nothing to paint: the tile went blank while the file was
 * fetched, then black while the first frame decoded. So the poster STAYS, with a
 * spinner over it (`.is-loading` on the trigger), and the player is built beside
 * it as `.is-pending` — laid invisibly over the poster's own box. Not `hidden`:
 * the gallery's own `display` on `.sp-shaped-gallery__img` outranks the attribute,
 * so a "hidden" player showed at once, under the spinner, and pushed the tile down. Playback is started inside the click, while the browser still counts
 * it as the user's gesture (autoplay rules); the poster gives way only when the
 * player reports it is ready — a `<video>` on `playing` (or `canplay`, when the
 * play call was refused and the controls are the way in), an embed's iframe on
 * `load`.
 *
 * A file that will not load puts everything back: the hidden player goes, the
 * spinner stops, and the tile can be clicked again. A second click while loading
 * does nothing — the source is taken off the figure for the duration.
 *
 * @param {HTMLElement} trigger The `.sp-shaped-gallery__play` button.
 * @return {void}
 */
function playInline( trigger ) {
	const figure = trigger.closest( '.sp-shaped-gallery__item' );
	const src = figure ? figure.dataset.videoSrc : '';
	if ( ! figure || ! src ) {
		return;
	}

	const player = buildPlayer(
		figure.ownerDocument,
		src,
		figure.dataset.videoProvider || '',
		trigger.querySelector( 'img' )
	);
	if ( ! player ) {
		// An embed URL that failed the allow-list: leave the poster in place.
		return;
	}

	// Taken off for the wait, so a second activation has nothing to swap.
	delete figure.dataset.videoSrc;
	trigger.classList.add( 'is-loading' );
	trigger.setAttribute( 'aria-busy', 'true' );
	player.classList.add( 'is-pending' );
	trigger.after( player );

	let settled = false;
	const reveal = () => {
		if ( settled ) {
			return;
		}
		settled = true;
		player.classList.remove( 'is-pending' );
		trigger.remove();
	};
	const restore = () => {
		if ( settled ) {
			return;
		}
		settled = true;
		player.remove();
		trigger.classList.remove( 'is-loading' );
		trigger.removeAttribute( 'aria-busy' );
		figure.dataset.videoSrc = src;
	};

	if ( 'VIDEO' !== player.tagName ) {
		player.addEventListener( 'load', reveal, { once: true } );
		return;
	}

	player.addEventListener( 'playing', reveal, { once: true } );
	player.addEventListener( 'error', restore, { once: true } );

	const play = player.play();
	if ( play && 'function' === typeof play.catch ) {
		// Autoplay refused (policy / decode): show the player as soon as it can
		// play, and its controls are the way in. A real error still restores.
		play.catch( () => {
			if ( player.readyState >= 3 ) {
				reveal();
			} else {
				player.addEventListener( 'canplay', reveal, { once: true } );
			}
		} );
	}
}

/**
 * Open a click-to-play tile's video in the popup.
 *
 * The same player Inline would swap into the tile, so the two modes frame every
 * provider identically. The tile itself is left as it is — closing the popup
 * returns to the poster, ready to play again.
 *
 * @param {HTMLElement} box     Gallery container.
 * @param {HTMLElement} trigger The `.sp-shaped-gallery__play` button.
 * @return {void}
 */
function playInPopup( box, trigger ) {
	const figure = trigger.closest( '.sp-shaped-gallery__item' );
	const src = figure ? figure.dataset.videoSrc : '';
	if ( ! figure || ! src ) {
		return;
	}

	const provider = figure.dataset.videoProvider || '';
	const player = buildPlayer(
		figure.ownerDocument,
		src,
		provider,
		trigger.querySelector( 'img' ),
		// AutoPlay is on unless the renderer emitted the opt-out.
		'0' !== box.dataset.videoAutoplay
	);
	if ( ! player ) {
		// An embed URL that failed the allow-list: nothing to open.
		return;
	}

	openVideoPopup( box, trigger, player, provider );
}

/**
 * Wire the click-to-play handler for a gallery: the play button swaps a player
 * into the tile, or opens it in the popup, per Video Play Mode.
 *
 * Delegated, so a tile appended by Load More / Infinity Scroll plays the same way
 * as one that was server-rendered, with no rebinding.
 *
 * @param {HTMLElement} box Gallery container.
 * @return {void}
 */
function bindVideo( box ) {
	const popup = 'popup' === box.dataset.video;

	box.addEventListener( 'click', ( event ) => {
		const trigger = event.target.closest( '.sp-shaped-gallery__play' );
		if ( ! trigger || ! box.contains( trigger ) ) {
			return;
		}
		event.preventDefault();
		if ( popup ) {
			playInPopup( box, trigger );
		} else {
			playInline( trigger );
		}
	} );
}

/**
 * Initialise the Image & Video behaviours for one gallery.
 *
 * Safe to call for every layout — each behaviour self-gates on what the renderer
 * emitted, so a gallery using none of them binds nothing.
 *
 * @param {HTMLElement} box Gallery container (`.sp-shaped-gallery`).
 * @return {void}
 */
export function initMedia( box ) {
	const preloader = box.classList.contains( 'sp-shaped-gallery--preloader' );
	const video = 'inline' === box.dataset.video || 'popup' === box.dataset.video;

	if ( preloader ) {
		// The placeholder only hides media once JS is running (see style.scss), so
		// without this class a no-JS page still shows every image.
		box.classList.add( 'is-js' );
		armPreloader( box );
	}
	if ( video ) {
		bindVideo( box );
	}

	// Ajax-appended tiles arrive later; only the preloader needs per-element work
	// (video playback is delegated on the container).
	if ( preloader ) {
		box.addEventListener( 'sp-shaped-gallery:page-loaded', () => armPreloader( box ) );
	}
}
