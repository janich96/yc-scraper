#!/usr/bin/env node
import { program } from 'commander';
import dotenv from 'dotenv';
import Table from 'cli-table3';
import chalk from 'chalk';
import { runScraper, ScraperOptions } from './scraper/extractor';
import { exportToMarkdown } from './output/markdown';

dotenv.config();

function printBanner() {
    const line = chalk.yellow('═'.repeat(60));
    console.log('\n' + line);
    console.log(chalk.bold.yellow('  ██╗   ██╗ ██████╗    ███████╗ ██████╗██████╗  █████╗ ██████╗  ███████╗██████╗'));
    console.log(chalk.bold.yellow('  ╚██╗ ██╔╝██╔════╝    ██╔════╝██╔════╝██╔══██╗██╔══██╗██╔══██╗ ██╔════╝██╔══██╗'));
    console.log(chalk.bold.yellow('   ╚████╔╝ ██║         ███████╗██║     ██████╔╝███████║██████╔╝ █████╗  ██████╔╝'));
    console.log(chalk.bold.yellow('    ╚██╔╝  ██║         ╚════██║██║     ██╔══██╗██╔══██║██╔═══╝  ██╔══╝  ██╔══██╗'));
    console.log(chalk.bold.yellow('     ██║   ╚██████╗    ███████║╚██████╗██║  ██║██║  ██║██║      ███████╗██║  ██║'));
    console.log(chalk.bold.yellow('     ╚═╝    ╚═════╝    ╚══════╝ ╚═════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝      ╚══════╝╚═╝  ╚═╝'));
    console.log(chalk.dim('  Y Combinator Startup Directory Scraper  ·  NodeMaven SDK'));
    console.log(line + '\n');
}

function wrapText(text: string, maxLen: number): string {
    if (!text || text.length <= maxLen) return text;
    return text.slice(0, maxLen - 3) + '...';
}

program
    .name('scrape')
    .description('Y Combinator Startup Directory Scraper with NodeMaven Proxy Support')
    .option('-q, --query <string>', 'Search query (e.g. "ai", "developer tools")', '')
    .option('-p, --pages <number>', 'Number of pages to scrape', (val) => parseInt(val, 10), 1)
    .option('--batch <string>', 'Filter by YC batch (e.g. W24, S23, W25)')
    .option('--industry <string>', 'Filter by industry (e.g. Fintech, B2B, Healthcare)')
    .option('--status <string>', 'Filter by company status: Active, Public, Acquired, Inactive')
    .option('--hiring', 'Filter for companies currently hiring')
    .option('--top', 'Filter for YC Top Companies only')
    .option('-a, --apikey <string>', 'NodeMaven API Key (overrides NODEMAVEN_APIKEY env)')
    .option('--proxy <string>', 'Custom proxy URL for testing (e.g. http://1.2.3.4:8080)')
    .option('-o, --output <path>', 'Save results to a Markdown file (e.g. results.md)')
    .option('--set-key <key>', 'Save NodeMaven API key to .env file')
    .option('--show-key', 'Show currently saved NodeMaven API key')
    .option('--clear-key', 'Remove NodeMaven API key from .env file')
    .addHelpText('after', `
  Examples:

    ${chalk.blue('Basic search with formatting:')}
      $ node dist/cli.js -q "fintech" -p 2
      $ node dist/cli.js -q "ai" --hiring

    ${chalk.blue('Using Categories & Filters:')}
      $ node dist/cli.js --industry "Healthcare" --batch "W24"
      $ node dist/cli.js --industry "B2B" --top

  Available Search Parameters & Categories:
    --industry : "B2B", "Healthcare", "Fintech", "Consumer", "Industrials", "Education", "Real Estate", ...
    --batch    : "W24", "S23", "W23", "S22", etc. (Season + Year)
    --status   : "Active", "Public", "Acquired", "Inactive"
`)
    .action(async (opts) => {
        printBanner();

        if (opts.setKey) {
            const fs = await import('fs');
            const path = await import('path');
            const envPath = path.resolve(process.cwd(), '.env');
            let envContent = '';
            if (fs.existsSync(envPath)) {
                envContent = fs.readFileSync(envPath, 'utf8');
            }
            if (envContent.includes('NODEMAVEN_APIKEY=')) {
                envContent = envContent.replace(/NODEMAVEN_APIKEY=.*/g, `NODEMAVEN_APIKEY=${opts.setKey}`);
            } else {
                envContent += (envContent.endsWith('\n') || envContent === '') ? '' : '\n';
                envContent += `NODEMAVEN_APIKEY=${opts.setKey}\n`;
            }
            fs.writeFileSync(envPath, envContent.trim() + '\n');
            console.log(chalk.green(`  ✓ NodeMaven API Key saved to .env\n`));
            process.exit(0);
        }

        if (opts.showKey) {
            const key = process.env.NODEMAVEN_APIKEY;
            if (key) {
                const masked = key.slice(0, 4) + '****' + key.slice(-4);
                console.log(chalk.green(`  ✓ Current NODEMAVEN_APIKEY: ${chalk.bold(masked)}\n`));
            } else {
                console.log(chalk.yellow('  ⚠  No NODEMAVEN_APIKEY found in .env\n'));
            }
            process.exit(0);
        }

        if (opts.clearKey) {
            const fs = await import('fs');
            const path = await import('path');
            const envPath = path.resolve(process.cwd(), '.env');
            if (fs.existsSync(envPath)) {
                let envContent = fs.readFileSync(envPath, 'utf8');
                envContent = envContent.replace(/NODEMAVEN_APIKEY=.*\r?\n?/g, '');
                fs.writeFileSync(envPath, envContent.trim() + (envContent.trim() ? '\n' : ''));
            }
            console.log(chalk.green('  ✓ NodeMaven API Key removed from .env\n'));
            process.exit(0);
        }

        if (!opts.query && !opts.batch && !opts.industry && !opts.status && !opts.hiring && !opts.top) {
            console.error(chalk.red('  ✗ Error: Provide at least one filter option (--query, --batch, --industry, etc.)'));
            process.exit(1);
        }

        const scraperOptions: ScraperOptions = {
            apiKey: opts.apikey,
            customProxy: opts.proxy,
            batch: opts.batch,
            industry: opts.industry,
            status: opts.status,
            isHiring: opts.hiring,
            topCompany: opts.top
        };

        const filterSummary = [
            opts.query && chalk.cyan(`query="${opts.query}"`),
            opts.batch && chalk.cyan(`batch=${opts.batch}`),
            opts.industry && chalk.cyan(`industry=${opts.industry}`),
            opts.status && chalk.cyan(`status=${opts.status}`),
            opts.hiring && chalk.cyan('hiring=true'),
            opts.top && chalk.cyan('topCompany=true')
        ].filter(Boolean).join('  ');

        console.log(chalk.bold('  Filters:'), filterSummary || chalk.dim('none'));
        console.log(chalk.bold('  Pages:  '), chalk.white(String(opts.pages)));
        console.log();

        const startTime = Date.now();

        try {
            const results = await runScraper(opts.query || '', opts.pages, scraperOptions);
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

            if (results.length === 0) {
                console.log(chalk.yellow('\n  ⚠  No companies found matching your filters.\n'));
                process.exit(0);
            }

            // ─── Results Table ─────────────────────────────────────
            console.log('\n' + chalk.bold.green(`  Found ${results.length} companies in ${elapsed}s\n`));

            const table = new Table({
                head: [
                    chalk.bold.cyan('#'),
                    chalk.bold.cyan('Company'),
                    chalk.bold.cyan('Batch'),
                    chalk.bold.cyan('Tags'),
                    chalk.bold.cyan('Description')
                ],
                colWidths: [4, 22, 8, 28, 60],
                wordWrap: true,
                style: { head: [], border: ['grey'] }
            });

            results.forEach((item, i) => {
                table.push([
                    chalk.dim(String(i + 1)),
                    chalk.white.bold(wrapText(item.name, 20)),
                    chalk.yellow(item.batch || '—'),
                    chalk.cyan(item.tags.slice(0, 3).join(', ') || '—'),
                    chalk.dim(wrapText(item.description, 57))
                ]);
            });

            console.log(table.toString());

            // ─── Footer ────────────────────────────────────────────
            const line = chalk.grey('─'.repeat(60));
            console.log('\n' + line);
            console.log(`  ${chalk.bold('Total:')} ${chalk.green(String(results.length))} companies  ·  ${chalk.bold('Time:')} ${chalk.white(elapsed + 's')}`);
            if (results.some(r => r.ycUrl)) {
                const sample = results.find(r => r.ycUrl);
                console.log(`  ${chalk.dim('Sample:')} ${chalk.blue(sample!.ycUrl)}`);
            }
            console.log(line + '\n');

            // ─── Markdown Export ───────────────────────────────────
            if (opts.output) {
                await exportToMarkdown(results, opts.query || '', scraperOptions, opts.output);
                console.log(chalk.green(`  ✓ Results saved to: ${chalk.bold(opts.output)}\n`));
            }

        } catch (error: any) {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            console.error(chalk.red(`\n  ✗ Scraping failed after ${elapsed}s: ${error.message}\n`));
            process.exit(1);
        }
    });

program.parse(process.argv);
