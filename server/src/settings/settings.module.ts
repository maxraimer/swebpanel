import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SystemModule } from '../system/system.module.js';
import { SettingsStoreModule } from './settings-store.module.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';
import { SystemSettings } from './system-settings.js';

@Module({
	imports: [SettingsStoreModule, AuthModule, NotificationsModule, SystemModule],
	controllers: [SettingsController],
	providers: [SettingsService, SystemSettings],
})
export class SettingsModule {}
