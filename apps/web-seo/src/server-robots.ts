export const AI_SEARCH_CRAWLERS: readonly string[] = [
  'OAI-SearchBot',
  'PerplexityBot',
  'Claude-SearchBot',
];

export const AI_TRAINING_CRAWLERS: readonly string[] = ['GPTBot', 'ClaudeBot', 'Google-Extended'];

export const NON_CANONICAL_ROBOTS_TXT = 'User-Agent: *\nDisallow: /\n';

export type CrawlerRuleDirective = 'Allow' | 'Disallow';

export interface RobotsPolicyOptions {
  readonly searchCrawlers?: readonly string[];
  readonly trainingCrawlers?: readonly string[];
  readonly searchDirective?: CrawlerRuleDirective;
  readonly trainingDirective?: CrawlerRuleDirective;
}

function formatCrawlerBlocks(
  crawlers: readonly string[],
  directive: CrawlerRuleDirective,
): string[] {
  return crawlers
    .map((agent) => agent.trim())
    .filter((agent) => agent.length > 0)
    .map((agent) => `User-agent: ${agent}\n${directive}: /`);
}

/**
 * Builds the canonical `/robots.txt` response with explicit policies for AI
 * search crawlers, AI model training crawlers, default crawlers, and discovery
 * pointers to `/sitemap.xml` and `/llms.txt`.
 */
export function buildRobotsTxt(siteUrl: string, options: RobotsPolicyOptions = {}): string {
  const baseUrl = siteUrl.replace(/\/+$/, '');
  const searchCrawlers = options.searchCrawlers ?? AI_SEARCH_CRAWLERS;
  const trainingCrawlers = options.trainingCrawlers ?? AI_TRAINING_CRAWLERS;
  const searchDirective = options.searchDirective ?? 'Allow';
  const trainingDirective = options.trainingDirective ?? 'Disallow';

  const sections: string[] = [];

  const searchBlocks = formatCrawlerBlocks(searchCrawlers, searchDirective);
  if (searchBlocks.length > 0) {
    sections.push(['# AI Search Crawlers', ...searchBlocks].join('\n\n'));
  }

  const trainingBlocks = formatCrawlerBlocks(trainingCrawlers, trainingDirective);
  if (trainingBlocks.length > 0) {
    sections.push(['# AI Model Training Crawlers', ...trainingBlocks].join('\n\n'));
  }

  sections.push('User-agent: *\nAllow: /');
  sections.push(`Sitemap: ${baseUrl}/sitemap.xml\n# llms.txt: ${baseUrl}/llms.txt`);

  return `${sections.join('\n\n')}\n`;
}
