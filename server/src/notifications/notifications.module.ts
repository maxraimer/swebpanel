import { Module } from '@nestjs/common';
import { SettingsStoreModule } from '../settings/settings-store.module.js';
import { SystemModule } from '../system/system.module.js';
import { NotifierService } from './notifier.service.js';

@Module({
	imports: [SettingsStoreModule, SystemModule],
	providers: [NotifierService],
	exports: [NotifierService],
})
export class NotificationsModule {}
