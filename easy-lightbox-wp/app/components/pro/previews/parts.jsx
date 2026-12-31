/**
 * The pieces the Pro feature previews are drawn from: a photo, a pointer and a few
 * line icons.
 *
 * Drawn, not loaded: a preview opens the moment a reader points at an option, so it
 * can wait on no image request, and drawn shapes stay sharp at any zoom. Every
 * piece is decoration inside an `aria-hidden` card.
 */

/**
 * A photo, drawn: a sky, a sun and a hill (or a sea, or a skyline), in one of
 * four palettes so a slide change reads as a different picture.
 *
 * @param {Object} props
 * @param {string} [props.kind='lake'] `lake`, `sunset`, `forest` or `city`.
 * @param {string} [props.className]   Extra classes.
 * @return {JSX.Element} Photo.
 */
export function Photo( { kind = 'lake', className = '' } ) {
	return (
		<span className={ `sp-shaped-gallery-pro-preview__photo is-${ kind } ${ className }`.trim() }>
			<span className="sp-shaped-gallery-pro-preview__sun" />
		</span>
	);
}

/**
 * The mouse pointer that shows where a reader would hover or click.
 *
 * @param {Object} props
 * @param {string} [props.className] Extra classes.
 * @return {JSX.Element} Pointer.
 */
export function Pointer( { className = '' } ) {
	return (
		<svg className={ `sp-shaped-gallery-pro-preview__pointer ${ className }`.trim() } viewBox="0 0 24 24" width="18" height="18" focusable="false">
			<path d="M5 2.5v16.2l4.3-4.1 2.9 6.6 2.6-1.1-2.9-6.5H18L5 2.5Z" fill="#1e1e1e" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
		</svg>
	);
}

/** Line icons, 24 × 24, drawn in `currentColor`. */
const ICONS = {
	expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
	zoom: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM15 15l5 5M10.5 7.5v6M7.5 10.5h6',
	share: 'M8.6 10.7l6.8-3.4M8.6 13.3l6.8 3.4M6 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM18 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM18 15.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z',
	download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
	close: 'M6 6l12 12M18 6 6 18',
	loop: 'M4.5 11a7.5 7.5 0 0 1 13-4.5M18.5 3v4h-4M19.5 13a7.5 7.5 0 0 1-13 4.5M5.5 21v-4h4',
	shield: 'M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6l7-3ZM9 12l2 2 4-4',
	copyright: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM14.6 9.4a3.7 3.7 0 1 0 0 5.2',
	sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
	moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
};

/**
 * One line icon.
 *
 * @param {Object} props
 * @param {string} props.name        Key of `ICONS`.
 * @param {number} [props.size=12]   Rendered size, px.
 * @param {string} [props.className] Extra classes.
 * @return {JSX.Element} Icon.
 */
export function Icon( { name, size = 12, className = '' } ) {
	return (
		<svg
			className={ `sp-shaped-gallery-pro-preview__icon ${ className }`.trim() }
			viewBox="0 0 24 24"
			width={ size }
			height={ size }
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			focusable="false"
		>
			<path d={ ICONS[ name ] } />
		</svg>
	);
}

/**
 * A row of names that cross-fade in one cell, with a dot per name, the current
 * one filled — a preview that cycles through choices says which it is showing and
 * that there are several. The CSS times each name and dot to its scene.
 *
 * @param {Object}        props
 * @param {Array<string>} props.names Choice names, in the order the scene shows them.
 * @return {JSX.Element} Caption.
 */
export function Names( { names } ) {
	return (
		<span className="sp-shaped-gallery-pro-preview__caption">
			<span className="sp-shaped-gallery-pro-preview__names">
				{ names.map( ( name ) => (
					<span key={ name } className="sp-shaped-gallery-pro-preview__name">
						{ name }
					</span>
				) ) }
			</span>
			<span className="sp-shaped-gallery-pro-preview__dots">
				{ names.map( ( name ) => (
					<span key={ name } className="sp-shaped-gallery-pro-preview__dot" />
				) ) }
			</span>
		</span>
	);
}
