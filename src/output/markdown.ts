import { writeFile } from 'fs/promises';
import { CompanyData, ScraperOptions } from '../scraper/extractor';

/**
 * Exports the scraped company results to a Markdown file with rich formatting.
 */
export async function exportToMarkdown(
    results: CompanyData[],
    query: string,
    options: ScraperOptions,
    outputPath: string
): Promise<void> {
    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    const filterLines: string[] = [];
    if (options.batch) filterLines.push(`| Batch          | \`${options.batch}\`     |`);
    if (options.industry) filterLines.push(`| Industry       | \`${options.industry}\`  |`);
    if (options.status) filterLines.push(`| Status         | \`${options.status}\`    |`);
    if (options.isHiring) filterLines.push(`| Hiring Filter  | Yes                    |`);
    if (options.topCompany) filterLines.push(`| Top Companies  | Yes                    |`);

    const filterTable = filterLines.length > 0
        ? `## Applied Filters\n\n| Filter | Value |\n|--------|-------|\n${filterLines.join('\n')}\n\n`
        : '';

    const companies = results.map((c, i) => {
        const tagLine = c.tags.length > 0 ? c.tags.map(t => `\`${t}\``).join(' · ') : '_No tags_';
        const batchLine = c.batch ? `**Batch:** ${c.batch}` : '';
        const locationLine = c.location ? `**Location:** ${c.location}` : '';
        const websiteLine = c.website ? `**Website:** [${c.website}](${c.website})` : '';
        const ycLine = c.ycUrl ? `**YC Profile:** [View on YC](${c.ycUrl})` : '';
        const hiringLine = c.isHiring ? '🟢 **Currently Hiring**' : '';

        const meta = [batchLine, locationLine, websiteLine, ycLine, hiringLine]
            .filter(Boolean).join('  ·  ');

        return `### ${i + 1}. ${c.name}

${meta}

**Tags:** ${tagLine}

${c.description || '_No description available._'}

---`;
    }).join('\n\n');

    const content = `# YC Companies: "${query}"

> Generated: ${timestamp}  
> Total results: **${results.length}** companies

${filterTable}## Companies

${companies}
`;

    await writeFile(outputPath, content, 'utf-8');
}
