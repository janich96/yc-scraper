import { buildYCUrl, ScraperOptions } from '../scraper/extractor';

describe('buildYCUrl', () => {
    it('should build a basic search URL with just a query', () => {
        const url = buildYCUrl('fintech');
        expect(url).toBe('https://www.ycombinator.com/companies?query=fintech');
    });

    it('should build a URL with batch filter', () => {
        const url = buildYCUrl('ai', { batch: 'W24' });
        expect(url).toContain('query=ai');
        expect(url).toContain('batch=W24');
    });

    it('should build a URL with multiple filters', () => {
        const options: ScraperOptions = {
            batch: 'S23',
            industry: 'Fintech',
            status: 'Active',
            isHiring: true,
            topCompany: true
        };
        const url = buildYCUrl('payments', options);
        expect(url).toContain('query=payments');
        expect(url).toContain('batch=S23');
        expect(url).toContain('industry=Fintech');
        expect(url).toContain('status=Active');
        expect(url).toContain('isHiring=true');
        expect(url).toContain('topCompany=true');
    });

    it('should not include undefined/false optional filters', () => {
        const url = buildYCUrl('saas', { batch: undefined, isHiring: false, topCompany: false });
        expect(url).not.toContain('batch=');
        expect(url).not.toContain('isHiring=');
        expect(url).not.toContain('topCompany=');
    });

    it('should handle an empty query with only filters', () => {
        const url = buildYCUrl('', { industry: 'Healthcare' });
        expect(url).not.toContain('query=');
        expect(url).toContain('industry=Healthcare');
    });

    it('should URL-encode special characters in the query', () => {
        const url = buildYCUrl('machine learning & ai');
        expect(url).toContain('machine+learning+%26+ai');
    });
});
