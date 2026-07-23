import { exportToMarkdown } from '../output/markdown';
import { CompanyData } from '../scraper/extractor';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

const mockCompanies: CompanyData[] = [
    {
        name: 'AcmeCorp',
        location: 'San Francisco, CA',
        description: 'AI-powered logistics platform.',
        batch: 'W24',
        tags: ['B2B', 'Logistics', 'AI'],
        website: 'https://acmecorp.io',
        status: 'Active',
        ycUrl: 'https://www.ycombinator.com/companies/acmecorp',
        isHiring: true
    },
    {
        name: 'TechStart',
        location: 'New York, NY',
        description: 'Developer tools for faster CI/CD.',
        batch: 'S23',
        tags: ['Developer Tools'],
        website: '',
        status: 'Active',
        ycUrl: 'https://www.ycombinator.com/companies/techstart',
        isHiring: false
    }
];

describe('exportToMarkdown', () => {
    let tmpFile: string;

    beforeEach(async () => {
        tmpFile = path.join(os.tmpdir(), `md_test_${Date.now()}.md`);
    });

    afterEach(async () => {
        await fs.unlink(tmpFile).catch(() => { });
    });

    it('should create a markdown file at the specified path', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const exists = await fs.access(tmpFile).then(() => true).catch(() => false);
        expect(exists).toBe(true);
    });

    it('should include the search query in the title', async () => {
        await exportToMarkdown(mockCompanies, 'logistics', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('# YC Companies: "logistics"');
    });

    it('should include the total count of companies', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('**2** companies');
    });

    it('should list each company as a numbered heading', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('### 1. AcmeCorp');
        expect(content).toContain('### 2. TechStart');
    });

    it('should include tags formatted as code spans', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('`B2B`');
        expect(content).toContain('`Logistics`');
    });

    it('should include the hiring badge for hiring companies', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('🟢 **Currently Hiring**');
    });

    it('should include filter table when filters are applied', async () => {
        await exportToMarkdown(mockCompanies, 'ai', { batch: 'W24', industry: 'B2B' }, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).toContain('## Applied Filters');
        expect(content).toContain('`W24`');
        expect(content).toContain('`B2B`');
    });

    it('should not include filter table when no filters are applied', async () => {
        await exportToMarkdown(mockCompanies, 'ai', {}, tmpFile);
        const content = await fs.readFile(tmpFile, 'utf-8');
        expect(content).not.toContain('## Applied Filters');
    });
});
