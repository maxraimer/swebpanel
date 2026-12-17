import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { msw } from 'msw/vite';

export default defineConfig({
	plugins: [react(), tailwindcss(), msw()],
	server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
});
