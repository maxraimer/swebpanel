import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SettingsStore } from './settings.store.js';

// Only the store, so auth can read settings without depending on the settings HTTP feature.
@Module({
	imports: [DatabaseModule],
	providers: [SettingsStore],
	exports: [SettingsStore],
})
export class SettingsStoreModule {}
