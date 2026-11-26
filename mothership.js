import { enhanceButtons } from './behaviors/button.js';
import { enhanceCheckboxes } from './behaviors/checkbox.js';
import { enhanceNavigation } from './behaviors/navigation.js';
import { enhanceScrolling } from './behaviors/scrolling.js';
import { enhanceSheets } from './behaviors/sheet.js';
import { enhanceSliders } from './behaviors/slider.js';
import { enhanceTextFields } from './behaviors/text-field.js';
import { CopyButton } from './elements/copy-button.js';

enhanceButtons();
enhanceCheckboxes();
enhanceNavigation();
enhanceScrolling();
enhanceSheets();
enhanceSliders();
enhanceTextFields();

CopyButton.define();
