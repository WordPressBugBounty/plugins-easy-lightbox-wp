/**
 * Layout-aware Inspector controls — the single seam that makes the first
 * ("Layout Settings") panel change with the selected layout.
 *
 * Each entry is a component that renders ONLY the controls a given layout
 * exposes (columns, row height, …) INLINE inside Layout Settings — no
 * `ChildPanelBody` of its own.
 *
 * Imported statically, never with `lazy( () => import() )`. A dynamic import made
 * webpack emit numbered chunks (`dist/block/283.js`) that its runtime fetched
 * behind WordPress's back, and WordPress loads translations only for the file it
 * enqueued (§5) — so every label in these controls stayed English on a translated
 * site. The three files are small; `verify-i18n.php` refuses a dynamic import.
 *
 * Adding a layout's own settings = drop a file in this folder + add one line to
 * `LAYOUT_CONTROLS`. Layouts with no override fall back to `ColumnsControls`
 * (the common column-based case), so most layouts need no entry.
 *
 * Each control component receives `{ attributes, setAttributes }`.
 */
// ColumnsControls is the shared fallback: any future column-based layout that
// exposes only a responsive "Columns" control (every current layout has its own
// entry below).
import ColumnsControls from './ColumnsControls';
import JustifiedControls from './JustifiedControls';
import MasonryControls from './MasonryControls';

/**
 * Per-layout overrides. Only list a layout when its controls differ from the
 * column-based default.
 *
 * @type {Object<string, Function>}
 */
export const LAYOUT_CONTROLS = {
	justified: JustifiedControls,
	masonry: MasonryControls,
	// Grid reuses Masonry's controls verbatim — same Layout Settings by design,
	// one component so the two never drift.
	grid: MasonryControls,
};

/**
 * Resolve the layout-specific controls component for a layout id.
 *
 * @param {string} layout Layout id (e.g. 'justified', 'grid').
 * @return {Function} Controls component.
 */
export function layoutControls( layout ) {
	return LAYOUT_CONTROLS[ layout ] || ColumnsControls;
}
