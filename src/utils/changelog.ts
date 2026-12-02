/** Uma versão do CHANGELOG.md (formato Keep a Changelog). */
export interface Release {
  version: string
  /** AAAA-MM-DD; vazio em "Não lançado". */
  date: string
  intro: string[]
  sections: { title: string; items: string[] }[]
}

/** Lê o CHANGELOG.md: "## [1.4.0] - 2026-12-02", "### Adicionado", itens "- …" e parágrafos. */
export function parseChangelog(md: string): Release[] {
  const releases: Release[] = []
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim()
    const head = /^## \[(.+?)\](?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/.exec(line)
    if (head) {
      releases.push({ version: head[1], date: head[2] ?? '', intro: [], sections: [] })
      continue
    }
    const release = releases.at(-1)
    if (!release || !line) continue
    if (line.startsWith('### ')) release.sections.push({ title: line.slice(4), items: [] })
    else if (/^[-*] /.test(line)) {
      const section = release.sections.at(-1) ?? (release.sections.push({ title: '', items: [] }), release.sections.at(-1)!)
      section.items.push(line.slice(2))
    } else if (release.sections.length) {
      // Continuação de um item quebrado em várias linhas.
      const items = release.sections.at(-1)!.items
      if (items.length) items[items.length - 1] += ` ${line}`
    } else release.intro.push(line)
  }
  return releases
}

/** "2026-12-02" -> "02/12/2026" */
export const formatReleaseDate = (date: string) => (date ? date.split('-').reverse().join('/') : '')
