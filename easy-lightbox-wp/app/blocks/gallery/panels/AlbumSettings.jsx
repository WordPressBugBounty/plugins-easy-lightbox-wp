/**
 * Album Settings — what an album's covers show (§26).
 *
 * ShapedGallery Pro's panel. Two switches over attributes the renderer already
 * reads: the photo count is the Content block's secondary line (`content.imageMeta`)
 * and the description is its description element (`content.imageDescription`, which
 * shows the album's text for the gallery, else the gallery's own).
 *
 * The third, Stacked covers (`album.stacked`), is a Pro feature
 * (`albumStackedCovers`): drawn where Pro's switch is, as a `ProLock` styled like
 * the switch it stands for — off, a PRO pill, the map's upgrade card on hover,
 * focus or click — and never written. A Pro album's stored `stacked: true` is kept as it is and drawn
 * flat, by the server and the canvas alike.
 */
import { __ } from '@wordpress/i18n';
import { ChildPanelBody, Toggle } from '@shaped-gallery/components';
import { ProLock } from '@shaped-gallery/components/pro';
import { FEATURE, isLocked } from '@shaped-gallery/components/pro/features';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @return {JSX.Element} Panel.
 */
export default function AlbumSettings( { attributes, setAttributes } ) {
	const content = attributes.content || {};
	const album = attributes.album || {};

	const setContent = ( patch ) => setAttributes( { content: { ...content, ...patch } } );

	return (
		<ChildPanelBody title={ __( 'Album Settings', 'easy-lightbox-wp' ) } initialOpen={ false }>
			<Toggle
				label={ __( 'Show photo count', 'easy-lightbox-wp' ) }
				checked={ !! content.imageMeta }
				onChange={ ( value ) => setContent( { imageMeta: value } ) }
			/>
			<Toggle
				label={ __( 'Show description', 'easy-lightbox-wp' ) }
				checked={ !! content.imageDescription }
				onChange={ ( value ) => setContent( { imageDescription: value, imageDescriptionSource: 'description' } ) }
			/>
			{ isLocked( FEATURE.ALBUM_STACKED_COVERS ) ? (
				<div className="sp-shaped-album-settings-lock">
					<ProLock feature={ FEATURE.ALBUM_STACKED_COVERS } className="sp-shaped-album-settings-lock__row">
						<span className="sp-shaped-album-settings-lock__label">{ __( 'Stacked covers', 'easy-lightbox-wp' ) }</span>
						<span className="sp-shaped-album-settings-lock__switch" aria-hidden="true" />
					</ProLock>
				</div>
			) : (
				<Toggle
					label={ __( 'Stacked covers', 'easy-lightbox-wp' ) }
					checked={ !! album.stacked }
					onChange={ ( value ) => setAttributes( { album: { ...album, stacked: value } } ) }
				/>
			) }
		</ChildPanelBody>
	);
}
