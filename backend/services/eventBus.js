import { EventEmitter } from 'events';

class DeltaEventBus extends EventEmitter {}

export const eventBus = new DeltaEventBus();
eventBus.setMaxListeners(250);
