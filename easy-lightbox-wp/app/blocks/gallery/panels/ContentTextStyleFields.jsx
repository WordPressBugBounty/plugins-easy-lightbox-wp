/**
 * The content's text Style fields — title typography + colour, then the secondary
 * text's. One set of fields in two homes, drawn the same in both: the Style tab of
 * Content Settings for a gallery's captions, and the Content part of Album
 * Settings' Style tab for an album's cover captions, which have no Content panel
 * (`album/kinds.js`). Pro's `ContentStyleFields` draws the same rows, then the
 * content box under them; this build keeps the box in Content Settings alone.
 *
 * Everything lands in `content`, which the `ContentStyle` contributor turns into
 * `--sp-shaped-gallery-ct-*` custom properties for galleries and albums alike
 * (editor mirror: `app/lib/style/content-vars.js`). The typography controls open
 * in a popover and write their grouped keys through a content shim.
 *
 * The secondary text is the description, and on an album the photo count too: the
 * count's line takes the description's typography and colour (style.scss,
 * "Secondary line"), so an album names the pair for what it styles (Details).
 *
 * Each half shows only while its text is drawn — the toggles the Settings tab owns.
 * A control for text that is not rendered is a control for nothing: the
 * hide-not-disable rule §6.9 settled on. Hiding a row never rewrites the stored
 * value, so turning the text back on restores its styling untouched.
 */
import { __ } from '@wordpress/i18n';
import { Typography, ColorPicker } from '@shaped-gallery/components';
import { TITLE_TYPE_DEFAULTS, DESC_TYPE_DEFAULTS } from '../type-defaults';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes        Block attributes.
 * @param {Function} props.setAttributes     setAttributes.
 * @param {boolean}  [props.showSecondary]   Whether the secondary text is drawn.
 *                                           Default: the description toggle.
 * @param {Object}   [props.secondaryLabels] `{ typography, color }` for the secondary
 *                                           text. Default: the description's.
 * @return {JSX.Element} Fields.
 */
export default function ContentTextStyleFields( { attributes, setAttributes, showSecondary, secondaryLabels } ) {
	const content = attributes.content || {};

	// setAttributes-shaped shim so Typography patches the content object instead of
	// a top-level attribute.
	const setContentAttr = ( patch ) => setAttributes( { content: { ...content, ...patch } } );
	const update = ( key, value ) => setContentAttr( { [ key ]: value } );

	const hasTitle = !! content.imageTitle;
	const hasSecondary = showSecondary ?? !! content.imageDescription;
	const labels = secondaryLabels ?? {
		typography: __( 'Description Typography', 'easy-lightbox-wp' ),
		color: __( 'Description Color', 'easy-lightbox-wp' ),
	};

	return (
		<>
			{ hasTitle && (
				<>
					<Typography
						label={ __( 'Title Typography', 'easy-lightbox-wp' ) }
						attributes={ content }
						setAttributes={ setContentAttr }
						typographyKey="titleTypography"
						fontSizeKey="titleFontSize"
						lineHeightKey="titleLineHeight"
						letterSpacingKey="titleLetterSpacing"
						wordSpacingKey="titleWordSpacing"
						defaults={ TITLE_TYPE_DEFAULTS }
					/>

					<ColorPicker
						label={ __( 'Title Color', 'easy-lightbox-wp' ) }
						value={ content.titleColor ?? '' }
						onChange={ ( color ) => update( 'titleColor', color ) }
						defaultColor=""
					/>
				</>
			) }

			{ hasSecondary && (
				<>
					<Typography
						label={ labels.typography }
						attributes={ content }
						setAttributes={ setContentAttr }
						typographyKey="descTypography"
						fontSizeKey="descFontSize"
						lineHeightKey="descLineHeight"
						letterSpacingKey="descLetterSpacing"
						wordSpacingKey="descWordSpacing"
						defaults={ DESC_TYPE_DEFAULTS }
					/>

					<ColorPicker
						label={ labels.color }
						value={ content.descColor ?? '' }
						onChange={ ( color ) => update( 'descColor', color ) }
						defaultColor=""
					/>
				</>
			) }
		</>
	);
}
