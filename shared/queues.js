import { BRAND } from './branding.js';
// Keep these IDs for existing database rows and API clients; display names can change.
export const QUEUES = [{ id: 'rolando', name: BRAND.queueNames?.rolando ?? 'Sticker printer', description: 'Sticker printer' }, { id: 'bambu', name: BRAND.queueNames?.bambu ?? '3D printer', description: '3D printer' }];
export const DEFAULT_QUEUE_COLUMNS = { id: 'Timestamp', person: 'Name', job: '', quantity: '', printer: '', status: 'Status', wait: 'Est. Time', personKey: '', waitUnit: '', readyValue: 'Serving', servingValue: 'Serving', nextValue: 'Up Next', waitingValues: ['', 'Up Next', 'Queued'], allowBlankStatus: true, ignoredStatuses: ['Completed', 'No show'], priority: '', priorityValue: 'Class', pickupValue: 'Ready for pickup', start: '', hours: '' };
export const queueName = id => QUEUES.find(queue => queue.id === id)?.name ?? 'Printer';
