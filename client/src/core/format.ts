export type FormatResult = { ok: true; text: string } | { ok: false; message: string };

export async function formatSql(text: string): Promise<FormatResult> {
  try {
    const { format } = await import('sql-formatter');
    const formatted = format(text, { language: 'postgresql', keywordCase: 'upper', tabWidth: 2 });
    return { ok: true, text: formatted };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
