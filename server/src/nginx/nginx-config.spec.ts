import { renderSite, serverNames } from './nginx-config.js';

describe('nginx config', () => {
	it('renders a proxy site over plain HTTP before the certificate', () => {
		const config = renderSite({ names: ['app.example.com'], redirectNames: [], target: { kind: 'proxy', port: 4001, websocket: true }, certificate: null, forceHttps: true, hsts: false, maxBody: '20m' });
		expect(config).toContain('listen 80;');
		expect(config).not.toContain('443');
		expect(config).toContain('proxy_pass http://127.0.0.1:4001;');
		expect(config).toContain('proxy_set_header Upgrade $http_upgrade;');
		expect(config).toContain('/.well-known/acme-challenge/');
		expect(serverNames(config)).toEqual(['app.example.com']);
	});

	it('renders HTTPS with a redirect from http and www', () => {
		const config = renderSite({ names: ['example.com'], redirectNames: ['www.example.com'], target: { kind: 'static', root: '/var/www/site/public' }, certificate: { fullchain: '/etc/letsencrypt/live/example.com/fullchain.pem', key: '/etc/letsencrypt/live/example.com/privkey.pem' }, forceHttps: true, hsts: true, maxBody: '1m' });
		expect(config.match(/server \{/g)).toHaveLength(3);
		expect(config).toContain('return 301 https://$host$request_uri;');
		expect(config).toContain('return 301 https://example.com$request_uri;');
		expect(config).toContain('Strict-Transport-Security');
		expect(serverNames(config)).toEqual(['example.com', 'www.example.com']);
	});
});
