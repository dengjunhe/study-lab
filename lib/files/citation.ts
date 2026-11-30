import type { NodeSource } from '@/lib/canvas/types';

const MIME_LABEL: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'text/plain': 'TXT',
};

export function describeSource(source: NodeSource): string {
  const label = MIME_LABEL[source.mime] ?? '文件';
  return source.pageCount ? `${label} · ${source.pageCount} 页` : label;
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 引用访问日期与导出文件名共用，固定 Asia/Shanghai，避免服务器时区导致跨零点差一天。 */
export function accessDate(date: Date): string {
  return DATE_FORMAT.format(date);
}

/** GB/T 7714：作者. 题名[EB/OL]. 年份. DOI/URL. 访问日期. 缺字段用占位，不编造。 */
export function buildCitation(
  source: NodeSource,
  title: string,
  accessedAt: Date = new Date(),
): string {
  const authors = source.authors?.trim() || '佚名';
  const name = title.trim() || source.name.replace(/\.[^.]+$/, '') || '未命名资料';
  const year = source.year?.trim() || '出版年不详';
  const doi = source.doi?.trim();
  const url = source.url?.trim();
  const locator = doi ? `DOI: ${doi}` : url;

  const parts = [`${authors}. ${name}[EB/OL]. ${year}.`];
  if (locator) parts.push(`${locator}.`);
  parts.push(`[${accessDate(accessedAt)}].`);

  return parts.join(' ');
}