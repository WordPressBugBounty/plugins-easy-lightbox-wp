/**
 * Read dashboard copy written in the shape it had before 1.1.1.
 *
 * `shaped_gallery_dashboard_config` is a public filter. Up to 1.1.0 its copy came in
 * pieces: About paragraphs as `{ prefix, strong, rest }`, the heading's tinted words
 * as `headingHighlight`, and the footer credit as `creditPrefix` / `creditMiddle` /
 * `creditLinkLabel`. 1.1.1 made each one a whole translatable sentence with inline
 * tags (§15). A filter still writing the old shape would otherwise print
 * "[object Object]" for a paragraph, or lose its custom credit without a word, so
 * the pieces are recognised here and drawn as 1.1.0 drew them.
 */

/**
 * Whether a value is a non-empty string.
 *
 * @param {*} value Value.
 * @return {boolean} True for a string with something in it.
 */
const filled = ( value ) => 'string' === typeof value && '' !== value;

/**
 * An About paragraph in the old `{ prefix, strong, rest }` shape, or null.
 *
 * @param {*} paragraph One entry of `about.paragraphs`.
 * @return {?{prefix: string, strong: string, rest: string}} Its pieces, missing ones empty.
 */
export function legacyParagraph( paragraph ) {
	if ( ! paragraph || 'object' !== typeof paragraph || Array.isArray( paragraph ) ) {
		return null;
	}

	const pieces = {
		prefix: filled( paragraph.prefix ) ? paragraph.prefix : '',
		strong: filled( paragraph.strong ) ? paragraph.strong : '',
		rest: filled( paragraph.rest ) ? paragraph.rest : '',
	};

	return pieces.prefix || pieces.strong || pieces.rest ? pieces : null;
}

/**
 * The old heading highlight, or '' when the heading is a sentence with `<mark>`.
 *
 * @param {Object} about The About copy.
 * @return {string} Words to tint after the heading.
 */
export function legacyHighlight( about ) {
	return filled( about?.headingHighlight ) ? about.headingHighlight : '';
}

/**
 * A footer credit in the old three-piece shape, or null.
 *
 * The link label is the piece the old footer could not draw without, so it decides.
 * The plugin itself no longer sends it, so its presence means a filter wrote it,
 * and it wins over the default sentence it was written to replace.
 *
 * @param {Object} footer The footer copy.
 * @return {?{prefix: string, middle: string, label: string}} Its pieces.
 */
export function legacyCredit( footer ) {
	if ( ! filled( footer?.creditLinkLabel ) ) {
		return null;
	}

	return {
		prefix: filled( footer.creditPrefix ) ? footer.creditPrefix : '',
		middle: filled( footer.creditMiddle ) ? footer.creditMiddle : '',
		label: footer.creditLinkLabel,
	};
}
