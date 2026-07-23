import { setupBrowser } from './browser-setup';
import chalk from 'chalk';
import { Page } from 'playwright';

export interface CompanyData {
    name: string;
    location: string;
    description: string;
    batch: string;
    tags: string[];
    website: string;
    status: string;
    ycUrl: string;
    isHiring: boolean;
}

export interface ScraperOptions {
    apiKey?: string;
    customProxy?: string;
    batch?: string;
    industry?: string;
    status?: string;
    isHiring?: boolean;
    topCompany?: boolean;
}

/**
 * Builds the Y Combinator directory URL with the given search and filter parameters.
 * URL params: query, batch, industry, status, isHiring, topCompany
 */
export function buildYCUrl(query: string, options: ScraperOptions = {}): string {
    const params = new URLSearchParams();
    if (query) params.set('query', query);
    if (options.batch) params.set('batch', options.batch);
    if (options.industry) params.set('industry', options.industry);
    if (options.status) params.set('status', options.status);
    if (options.isHiring) params.set('isHiring', 'true');
    if (options.topCompany) params.set('topCompany', 'true');
    return `https://www.ycombinator.com/companies?${params.toString()}`;
}

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

export async function runScraper(query: string, maxPages: number, options: ScraperOptions = {}): Promise<CompanyData[]> {
    const { browser, context } = await setupBrowser(options);
    const page = await context.newPage();
    const results: CompanyData[] = [];

    try {
        const targetUrl = buildYCUrl(query, options);
        console.log(chalk.blue(`\n  Navigating to: ${targetUrl}\n`));
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 60000 });

        // Allow the React SPA to fully render
        await delay(3000);

        for (let currentPage = 1; currentPage <= maxPages; currentPage++) {
            console.log(chalk.blue(`  Scraping page ${currentPage} of ${maxPages}...`));

            await autoScroll(page);
            await delay(1500);

            const currentResults = await extractCompanies(page);
            results.push(...currentResults);
            console.log(chalk.green(`  ✓ Extracted ${currentResults.length} companies from page ${currentPage}.`));

            if (currentPage < maxPages) {
                const navigated = await goToNextPage(page);
                if (!navigated) {
                    console.log(chalk.yellow('  ⚠ No more pages available.'));
                    break;
                }
                await delay(3000);
            }
        }

    } finally {
        await browser.close();
    }

    // Deduplicate by ycUrl, or by name if ycUrl is missing
    const seen = new Set<string>();
    return results.filter(r => {
        const key = r.ycUrl || r.name;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

async function extractCompanies(page: Page): Promise<CompanyData[]> {
    return page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('a[href^="/companies/"]'));
        const companies: any[] = [];

        for (const card of cards) {
            const href = card.getAttribute('href') || '';

            // Skip pagination arrows or nav links
            if (!href.match(/\/companies\/[a-z0-9-]+$/i)) continue;

            const nameEl = card.querySelector('.coName, span.font-bold, span[class*="coName"]');
            const name = nameEl?.textContent?.trim() || '';
            if (!name) continue;

            // Location / batch row — typically "Location · Batch"
            const metaEl = card.querySelector('.coLocation, span[class*="coLocation"]');
            const metaText = metaEl?.textContent?.trim() || '';
            const metaParts = metaText.split('·').map((s: string) => s.trim());
            const location = metaParts[0] || '';
            const batch = metaParts[1] || '';

            // Tags / industries span elements
            const tagEls = Array.from(card.querySelectorAll('span[class*="coLabels"] span, .pill-tag, span[class*="tag"], .labels span'));
            const tags = tagEls.map((el: Element) => el.textContent?.trim()).filter(Boolean) as string[];

            // Description
            const descEl = card.querySelector('.coDescription, span[class*="coDescription"], span[class*="prose"]');
            const description = descEl?.textContent?.trim() || '';

            // Check if "Hiring" badge is present
            const isHiring = !!card.querySelector('[class*="hiring"], [title*="hiring"], [data-tooltip*="hiring"]');

            companies.push({
                name,
                location,
                description,
                batch,
                tags,
                website: '',
                status: '',
                ycUrl: `https://www.ycombinator.com${href}`,
                isHiring
            });
        }

        return companies;
    });
}

async function goToNextPage(page: Page): Promise<boolean> {
    try {
        // YC uses button with text "Load more" or next page arrow
        const loadMoreBtn = await page.$('button:has-text("Load more"), button:has-text("Next"), [aria-label="Next"]');
        if (!loadMoreBtn) return false;

        const isDisabled = await loadMoreBtn.evaluate((el: Element) => {
            const btn = el as HTMLButtonElement;
            return btn.disabled || btn.classList.contains('disabled') || btn.hasAttribute('disabled');
        });

        if (isDisabled) return false;

        await loadMoreBtn.click();
        return true;
    } catch {
        return false;
    }
}

async function autoScroll(page: Page): Promise<void> {
    await page.evaluate(async () => {
        await new Promise<void>(resolve => {
            let totalHeight = 0;
            const distance = 400;
            const timer = setInterval(() => {
                window.scrollBy(0, distance);
                totalHeight += distance;
                if (totalHeight >= document.body.scrollHeight) {
                    clearInterval(timer);
                    resolve();
                }
            }, 150);
        });
    });
}
