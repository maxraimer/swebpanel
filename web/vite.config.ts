import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { msw } from 'msw/vite';

export default defineConfig(({ mode }) => {
	// DEV_HOST / DEV_ALLOWED_HOSTS from .env.local open the dev server beyond this machine
	// (e.g. to Windows outside the VM); without them it listens on 127.0.0.1 only.
	const env = loadEnv(mode, import.meta.dirname, 'DEV_');
	const allowedHosts = env.DEV_ALLOWED_HOSTS ? env.DEV_ALLOWED_HOSTS.split(',').map((host) => host.trim()) : undefined;

	return {
		plugins: [react(), tailwindcss(), msw()],
		server: {
			host: env.DEV_HOST || '127.0.0.1',
			allowedHosts,
			// ws: the terminal's WebSocket goes through the same proxy; xfwd: the server sees the browser's address.
			proxy: { '/api': { target: 'http://127.0.0.1:3000', ws: true, xfwd: true } },
		},
	};
});
