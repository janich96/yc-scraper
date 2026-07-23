import { chromium } from 'playwright-extra';
import { Browser, BrowserContext } from 'playwright';
import stealthPlugin from 'puppeteer-extra-plugin-stealth';
const { NodeMavenClient } = require('@nodemaven/sdk');
import chalk from 'chalk';

chromium.use(stealthPlugin());

export async function setupBrowser(options: { apiKey?: string; customProxy?: string } = {}): Promise<{ browser: Browser; context: BrowserContext }> {
    let proxyConfig = undefined;

    if (options.customProxy) {
        console.log(chalk.blue(`Using custom proxy configuration: ${options.customProxy}`));
        let proxyUrl = options.customProxy;
        if (!proxyUrl.startsWith('http://') && !proxyUrl.startsWith('https://')) {
            proxyUrl = `http://${proxyUrl}`;
        }
        try {
            const url = new URL(proxyUrl);
            proxyConfig = {
                server: `${url.protocol}//${url.host}`,
                username: url.username ? decodeURIComponent(url.username) : undefined,
                password: url.password ? decodeURIComponent(url.password) : undefined
            };
        } catch {
            proxyConfig = { server: options.customProxy };
        }
    } else {
        const apiKey = options.apiKey || process.env.NODEMAVEN_APIKEY;
        if (apiKey) {
            try {
                console.log(chalk.blue('NodeMaven API Key found. Initializing NodeMaven client...'));
                const client = new NodeMavenClient({ apiKey });

                console.log(chalk.blue('Fetching NodeMaven sticky session proxy config for US...'));
                const proxySettings = await client.getProxyConfig({ country: 'US', connectionType: 'sticky' });

                proxyConfig = {
                    server: `http://${proxySettings.host}:${proxySettings.http_port}`,
                    username: proxySettings.username,
                    password: proxySettings.password
                };
                console.log(chalk.green('NodeMaven proxy configured successfully.'));
            } catch (error: any) {
                console.warn(chalk.yellow(`Warning: Failed to fetch NodeMaven proxy configurations (${error.message}). Falling back to direct connection.`));
            }
        } else {
            console.warn(chalk.yellow('Warning: Launching browser without a proxy (direct connection).'));
        }
    }

    let browser: Browser;
    try {
        browser = await chromium.launch({
            headless: true,
            proxy: proxyConfig ? proxyConfig : undefined
        });
    } catch (err: any) {
        if (err.message?.includes('Executable') || err.message?.includes('playwright install')) {
            throw new Error(
                'Chromium browser not found.\n\n' +
                '  Please run the following command first:\n\n' +
                '    npx playwright install chromium\n'
            );
        }
        throw err;
    }

    const context = await browser.newContext();

    return { browser, context };
}
