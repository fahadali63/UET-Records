import { splitTitle } from '../../core/records/extract';

/** Display name and section for a saved course; also tidies titles saved by older versions. */
export function nameOf(c: { code: string; title: string; section?: string }): { title: string; section: string } {
  const t = splitTitle(c.title);
  return { title: t.title || c.code, section: c.section || t.section };
}
