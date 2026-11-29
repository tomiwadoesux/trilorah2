import saved from './website-dot-look';
import { sanitizeDotLook, type DotLook } from '../../../../src/design/screens/dotLook';

/**
 * The dot patches as the website draws them. The desktop app keeps its own
 * original look (DOT_LOOK); this one is tuned in /lab/dots.
 */
export const WEBSITE_DOT_LOOK: DotLook = sanitizeDotLook(saved);
