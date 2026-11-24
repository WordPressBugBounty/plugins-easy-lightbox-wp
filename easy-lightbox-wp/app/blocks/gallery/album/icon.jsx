/**
 * Album variation icon — the album mark at the 24px Gutenberg reserves for a block icon.
 *
 * The artwork lives with `AlbumMark` in `app/icons/index.js`. Like `../icon.jsx`,
 * this file exists only because `registerBlockVariation` wants an element rather
 * than a component.
 */
import { AlbumMark } from '@shaped-gallery/icons';

const albumIcon = <AlbumMark size={ 24 } />;

export default albumIcon;
