// The behaviors the docs site uses, linked on every page. A site that wants every
// behavior links `mothership.js` instead.

import { enhanceScrolling } from '../behaviors/scrolling.js';
import { enhanceSheets } from '../behaviors/sheet.js';

enhanceScrolling();
enhanceSheets();
