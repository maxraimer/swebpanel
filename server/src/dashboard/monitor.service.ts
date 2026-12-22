import { statfs } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NotifierService } from '../notifications/notifier.service.js';
import { Systemd } from '../system/systemd.js';

// Once a minute: failed services and a full disk become notices (if enabled in the settings).
@Injectable()
export class MonitorService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(MonitorService.name);
	private timer: NodeJS.Timeout | undefined;

	constructor(private readonly systemd: Systemd, private readonly notifier: NotifierService) {}

	onModuleInit() {
		this.timer = setInterval(() => void this.check(), 60_000);
		this.timer.unref();
	}

	onModuleDestroy() {
		clearInterval(this.timer);
	}

	private async check() {
		try {
			for (const unit of await this.systemd.failedServiceUnits()) {
				const name = unit.replace(/\.service$/, '');
				await this.notifier.notify({ event: 'service-failed', title: `Сервіс ${name} впав`, message: `systemd позначив ${unit} як failed. Журнал: journalctl -u ${unit}` }, `failed:${unit}`);
			}
			const disk = await statfs('/');
			const percent = 100 - (disk.bavail / disk.blocks) * 100;
			if (percent >= 90) {
				await this.notifier.notify({ event: 'disk-full', title: `Диск заповнений на ${Math.round(percent)}%`, message: `Вільно ${Math.round((disk.bavail * disk.bsize) / 1024 ** 3)} ГБ на /` }, 'disk-full');
			}
		} catch (error) {
			this.logger.warn(`Перевірка стану не вдалася: ${String(error)}`);
		}
	}
}
