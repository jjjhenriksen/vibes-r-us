import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';
export const notifications = sqliteTable('notifications', { userId: text('user_id').notNull(), id: text('id').notNull(), payload: text('payload').notNull(), lastFired: text('last_fired') }, table => [primaryKey({ columns: [table.userId, table.id] })]);
export const images = sqliteTable('images', { userId: text('user_id').notNull(), id: text('id').notNull(), contentType: text('content_type').notNull(), size: integer('size').notNull(), createdAt: text('created_at').notNull() }, table => [primaryKey({ columns: [table.userId, table.id] })]);

export const printerQueueDeliveries = sqliteTable('printer_queue_deliveries', { userId: text('user_id').notNull(), source: text('source').notNull(), jobId: text('job_id').notNull(), deliveredAt: text('delivered_at').notNull() }, table => [primaryKey({ columns: [table.userId, table.source, table.jobId] })]);
export const printerQueueSources = sqliteTable('printer_queue_sources', { userId: text('user_id').primaryKey(), url: text('url').notNull() });

export const displaySettings = sqliteTable('display_settings', { userId: text('user_id').primaryKey(), idleMessage: text('idle_message').notNull() });

export const queueSettings = sqliteTable('queue_settings', { userId: text('user_id').notNull(), queueId: text('queue_id').notNull(), payload: text('payload').notNull() }, table => [primaryKey({ columns: [table.userId, table.queueId] })]);
