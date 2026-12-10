import i0 from 'lucide/icons/arrow-down-left.svg?raw';
import i1 from 'lucide/icons/arrow-down-to-line.svg?raw';
import i2 from 'lucide/icons/arrow-right.svg?raw';
import i3 from 'lucide/icons/arrow-up-right.svg?raw';
import i4 from 'lucide/icons/circle-stop.svg?raw';
import i5 from 'lucide/icons/copy.svg?raw';
import i6 from 'lucide/icons/focus.svg?raw';
import i7 from 'lucide/icons/github.svg?raw';
import i8 from 'lucide/icons/hexagon.svg?raw';
import i9 from 'lucide/icons/minus.svg?raw';
import i10 from 'lucide/icons/plus.svg?raw';
import i11 from 'lucide/icons/scan-line.svg?raw';
import i12 from 'lucide/icons/search.svg?raw';
import i13 from 'lucide/icons/waypoints.svg?raw';

const icons = {
  'arrow-down-left': i0, 'arrow-down-to-line': i1, 'arrow-right': i2, 'arrow-up-right': i3,
  'circle-stop': i4, copy: i5, focus: i6, github: i7, hexagon: i8, minus: i9,
  plus: i10, 'scan-line': i11, search: i12, waypoints: i13,
};
export const icon = name => icons[name] ?? '';
