import arrowDown from 'lucide/icons/arrow-down.svg?raw';
import arrowDownLeft from 'lucide/icons/arrow-down-left.svg?raw';
import arrowDownToLine from 'lucide/icons/arrow-down-to-line.svg?raw';
import arrowRight from 'lucide/icons/arrow-right.svg?raw';
import arrowUp from 'lucide/icons/arrow-up.svg?raw';
import arrowUpRight from 'lucide/icons/arrow-up-right.svg?raw';
import chevronDown from 'lucide/icons/chevron-down.svg?raw';
import circleStop from 'lucide/icons/circle-stop.svg?raw';
import copy from 'lucide/icons/copy.svg?raw';
import focus from 'lucide/icons/focus.svg?raw';
import minus from 'lucide/icons/minus.svg?raw';
import plus from 'lucide/icons/plus.svg?raw';
import waypoints from 'lucide/icons/waypoints.svg?raw';

const icons = {
  'arrow-down': arrowDown, 'arrow-down-left': arrowDownLeft, 'arrow-down-to-line': arrowDownToLine,
  'arrow-right': arrowRight, 'arrow-up': arrowUp, 'arrow-up-right': arrowUpRight,
  'chevron-down': chevronDown, 'circle-stop': circleStop, copy, focus, minus, plus, waypoints,
};
export const icon = name => icons[name] ?? '';
