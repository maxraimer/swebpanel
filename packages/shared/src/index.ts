import { z } from 'zod';

// Built-in Zod messages (wrong type, too short, …) in Ukrainian, on the server and in the browser.
z.config(z.locales.uk());

export * from './service.js';
export * from './api-error.js';
export * from './auth.js';
export * from './settings.js';
export * from './common.js';
export * from './user.js';
export * from './ssh.js';
export * from './firewall.js';
export * from './logs.js';
export * from './dashboard.js';
export * from './job.js';
export * from './nginx.js';
export * from './domain.js';
export * from './project.js';
export * from './database.js';
export * from './backup.js';
export * from './files.js';
export * from './terminal.js';
