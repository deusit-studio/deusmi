import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import type { ConfigEnv, UserConfig, Plugin } from 'vite';
import { loadEnv } from 'vite';
import { viteMockServe } from 'vite-plugin-mock';
import svgLoader from 'vite-svg-loader';

import { miotDocsPlugin } from './vite-plugins/miot-docs';
import UnoCSS from 'unocss/vite'
import AutoImport from "unplugin-auto-import/vite";
import Components from "unplugin-vue-components/vite";
import { NaiveUiResolver } from "unplugin-vue-components/resolvers";

import process from "node:process";
const host = process.env.TAURI_DEV_HOST;
const CWD = process.cwd();

function devCorsProxy(): Plugin {
    return {
        name: 'dev-cors-proxy',
        configureServer(server) {
            server.middlewares.use('/__proxy', (req, res) => {
                const u = new URL(req.url || '/', 'http://localhost');
                const target = u.searchParams.get('url');
                if (!target) {
                    res.statusCode = 400;
                    return res.end('missing url');
                }
                const t = new URL(target);
                const mod = t.protocol === 'https:' ? https : http;

                const headers: Record<string, any> = { ...req.headers, host: t.host };
                delete headers.origin;
                delete headers.referer;

                if (headers['x-forwarded-user-agent']) {
                    headers['user-agent'] = headers['x-forwarded-user-agent'];
                    delete headers['x-forwarded-user-agent'];
                }
                if (headers['x-forwarded-cookie']) {
                    headers['cookie'] = headers['x-forwarded-cookie'];
                    delete headers['x-forwarded-cookie'];
                }

                const preq = mod.request(target, { method: req.method, headers }, (pres) => {
                    const status = pres.statusCode || 502;
                    const responseHeaders: Record<string, any> = { ...pres.headers };

                    // 备份 Set-Cookie 供前端读取
                    const rawSetCookies = pres.headers['set-cookie'];
                    if (rawSetCookies) {
                        const list = Array.isArray(rawSetCookies) ? rawSetCookies : [rawSetCookies];
                        responseHeaders['x-set-cookie'] = JSON.stringify(list);
                    }

                    if (status >= 300 && status < 400 && pres.headers.location) {
                        responseHeaders['x-redirect-location'] = pres.headers.location;
                        responseHeaders['x-original-status'] = String(status);
                        delete responseHeaders.location;
                        res.writeHead(200, responseHeaders);
                    } else {
                        res.writeHead(status, responseHeaders);
                    }

                    pres.pipe(res);
                });
                preq.on('error', (e) => {
                    res.statusCode = 502;
                    res.end(e.message);
                });
                req.pipe(preq);
            });
        },
    };
}

// https://vite.dev/config/
export default ({ mode }: ConfigEnv): UserConfig => {
    const { VITE_BASE_URL, VITE_API_URL_PREFIX } = loadEnv(mode, CWD);
    return {
        base: VITE_BASE_URL,
        resolve: {
            extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue'],
            alias: {
                '@': path.resolve(import.meta.dirname, './src'),
                '@deusmi/miot': path.resolve(import.meta.dirname, './packages/miot/src/index.ts'),
            },
        },
        plugins: [
            devCorsProxy(),   // ✅ 放在最前面，确保 /__proxy 优先命中
            vue(),
            vueJsx(),
            AutoImport({
                imports: ["vue", "pinia", "vue-router"],
                dirs: ["src/composables", "src/locales", "src/stores/modules"],
                dts: "src/types/auto-imports.d.ts",
            }),
            Components({
                resolvers: [NaiveUiResolver()],
                dts: "src/types/components.d.ts",
            }),
            svgLoader(),
            UnoCSS(),
            viteMockServe({
                mockPath: 'mock',
                enable: true,
            }),
            miotDocsPlugin(),
        ],
        clearScreen: false,
        server: {
            port: 1420,
            strictPort: true,
            host: host || false,
            allowedHosts: true,
            hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
            watch: { ignored: ["**/src-tauri/**"] },
        },
    }
};