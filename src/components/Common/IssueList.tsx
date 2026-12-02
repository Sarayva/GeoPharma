import type { Issue } from '../../services/validation/rules'

const PREFIX = { ERROR: 'Erro: ', BLOCKING: 'Bloqueante: ', WARNING: '' }

/** Pendências com a cor do nível (erro e bloqueante em vermelho, aviso em âmbar). */
export function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <>
      {issues.map((i) => (
        <div key={i.code + i.message} className={`issue ${i.level.toLowerCase()}`}>{PREFIX[i.level]}{i.message}</div>
      ))}
    </>
  )
}

/** Selo com a quantidade de pendências; a dica lista as mensagens. */
export function IssueBadge({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null
  const severe = issues.some((i) => i.level !== 'WARNING')
  return (
    <span className={severe ? 'badge severe' : 'badge'} title={issues.map((i) => i.message).join('\n')}>
      {issues.length} {issues.length === 1 ? 'pendência' : 'pendências'}
    </span>
  )
}
