import { HaTouchCardSlot } from './card-slot';
import { HaTouch } from './ha-touch';

if (customElements.get('ha-touch-card-slot') === undefined) {
  customElements.define('ha-touch-card-slot', HaTouchCardSlot);
}

if (customElements.get('ha-touch') === undefined) {
  customElements.define('ha-touch', HaTouch);
}