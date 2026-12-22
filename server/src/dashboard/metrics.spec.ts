import { parseCpu, parseNetDev } from './metrics-sampler.js';
import { parseSimulation } from './updates.service.js';

describe('metrics', () => {
	it('reads CPU times', () => {
		expect(parseCpu('cpu  100 0 50 800 50 0 0 0 0 0\ncpu0 1 2 3')).toEqual({ busy: 150, total: 1000 });
	});

	it('sums traffic without loopback and container bridges', () => {
		const text = 'Inter-|\n face |\n    lo: 500 1 0 0 0 0 0 0 500 1 0 0 0 0 0 0\n  eth0: 1000 1 0 0 0 0 0 0 200 1 0 0 0 0 0 0\nveth12: 77 1 0 0 0 0 0 0 77 1 0 0 0 0 0 0\n';
		expect(parseNetDev(text)).toEqual({ rx: 1000, tx: 200 });
	});

	it('parses apt simulation', () => {
		const output = 'Inst openssl [3.0.13-0ubuntu3.4] (3.0.13-0ubuntu3.5 Ubuntu:24.04/noble-security [amd64])\nConf openssl\nInst newpkg (1.0 Ubuntu:24.04/noble-updates [all])\n';
		expect(parseSimulation(output)).toEqual([
			{ name: 'openssl', from: '3.0.13-0ubuntu3.4', to: '3.0.13-0ubuntu3.5', isSecurity: true },
			{ name: 'newpkg', from: '', to: '1.0', isSecurity: false },
		]);
	});
});
