// How a photo is prepared and read. The app (ocr.ts, canvas) and the reading eval (ocr-eval/passes.ts,
// sharp) both use these, so the eval measures the app's own settings.

/** Photos are read at most this size (long side, px). */
export const MAX_SIDE = 2000;

/** The tilt is measured on a copy this size: enough rows of print, a fraction of the work. */
export const SKEW_SIDE = 800;

/** Contrast applied to the grey photo (CSS contrast(); 1 is unchanged). */
export const CONTRAST = 1.2;

/**
 * Tesseract's threshold: 0 is one level for the whole photo (Otsu), 2 is a local one (Sauvola) that
 * keeps print under glare or shadow. Reading with both and voting found more fields and showed no
 * wrong value as read on damaged copies of real photos (ocr.eval.ts).
 */
export const THRESHOLDS = ['0', '2'] as const;
