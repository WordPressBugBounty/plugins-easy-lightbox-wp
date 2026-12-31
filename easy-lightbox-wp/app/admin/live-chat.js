/**
 * Crisp live chat loader.
 *
 * Crisp is a third-party service, so its script is requested only when an admin
 * asks for the chat: a click on the dashboard's support button ({@link startCrisp}).
 * Opening a ShapedGallery screen requests nothing from crisp.chat. That is the
 * consent WordPress.org's guideline on external services asks for, and what the
 * readme's External Services entry promises.
 *
 * The script is injected from JS rather than printed by PHP so it can only ever
 * load where the dashboard SPA actually mounts — one admin screen, behind the
 * `manage_options` gate — and only with a website id. `SHAPED_GALLERY_CRISP_WEBSITE_ID`
 * defined as '' in `wp-config.php` leaves no id, and the button becomes a plain link
 * to the support page. The Live Chat Support switch in Advanced Controls decides
 * whether the button is offered at all, through {@link setCrispVisible}.
 *
 * Crisp is configured through two globals it reads on boot, which is why they are
 * set before the script tag is appended.
 */

const CRISP_SRC = 'https://client.crisp.chat/l.js';

/**
 * Load Crisp once.
 *
 * Idempotent: a second call while Crisp is present is a no-op, so a React
 * re-mount cannot end up with two launchers. A script that fails to load (an
 * ad-blocker, a network that refuses crisp.chat) takes its globals and tag with it,
 * so a later call starts from scratch instead of finding a dead `$crisp` queue.
 *
 * @param {string}   websiteId Crisp website id (a UUID, validated server-side).
 * @param {Function} [onError] Called when the script fails to load.
 * @return {boolean} Whether Crisp is now loading or already loaded.
 */
export function initCrisp( websiteId, onError ) {
	if ( ! websiteId ) {
		return false;
	}

	if ( window.$crisp ) {
		return true;
	}

	window.$crisp = [];
	window.CRISP_WEBSITE_ID = websiteId;

	const script = document.createElement( 'script' );
	script.src = CRISP_SRC;
	script.async = true;
	script.addEventListener( 'error', () => {
		delete window.$crisp;
		delete window.CRISP_WEBSITE_ID;
		script.remove();
		if ( onError ) {
			onError();
		}
	} );
	document.head.appendChild( script );

	return true;
}

/**
 * Load Crisp, if it is not on the page yet, and open its chat window.
 *
 * The one entry point that requests the third-party script, and it runs only from a
 * click on the support button. `chat:open` is queued like every other Crisp command,
 * so it opens the window as soon as the script boots.
 *
 * Loading takes a moment, and the caller's button must not leave the corner empty in
 * the meantime, so `onReady` reports the hand-over: Crisp's `session:loaded` (its
 * launcher is drawn) or `chat:opened` (the window we asked for is up), whichever
 * comes first, once. Both are queued as `on` commands, which Crisp binds when it
 * boots. `onError` reports a script that never loads.
 *
 * @param {string}   websiteId          Crisp website id (a UUID, validated server-side).
 * @param {Object}   [handlers]         Optional callbacks.
 * @param {Function} [handlers.onReady] Called once Crisp's chat is on screen.
 * @param {Function} [handlers.onError] Called when the script fails to load.
 * @return {boolean} Whether Crisp is now loading or open.
 */
export function startCrisp( websiteId, { onReady, onError } = {} ) {
	if ( ! initCrisp( websiteId, onError ) ) {
		return false;
	}

	if ( onReady ) {
		let told = false;
		const ready = () => {
			if ( ! told ) {
				told = true;
				onReady();
			}
		};
		window.$crisp.push( [ 'on', 'session:loaded', ready ] );
		window.$crisp.push( [ 'on', 'chat:opened', ready ] );
	}

	openCrisp();

	return true;
}

/**
 * Apply the Live Chat Support switch to a chat that is already on the page.
 *
 * Never loads anything: until an admin opens the chat there is nothing to show or
 * hide, and the switch only decides whether the support button is offered. Once
 * Crisp has loaded (the admin opened it, then saved the switch off on the same
 * page) it is hidden, because a loaded third-party script cannot be unloaded, and
 * shown again when the switch goes back on. `chat:show` and `chat:hide` are queued
 * like every other Crisp command, so they work before and after the script boots.
 *
 * @param {boolean} visible Whether the switch is on.
 * @return {boolean} Whether a loaded Crisp is now showing.
 */
export function setCrispVisible( visible ) {
	if ( ! window.$crisp ) {
		return false;
	}

	window.$crisp.push( [ 'do', visible ? 'chat:show' : 'chat:hide' ] );

	return !! visible;
}

/**
 * Open the chat window, if Crisp has booted.
 *
 * @return {void}
 */
export function openCrisp() {
	if ( ! window.$crisp ) {
		return;
	}
	window.$crisp.push( [ 'do', 'chat:open' ] );
}
