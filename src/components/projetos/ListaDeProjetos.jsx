// A lista ao lado da página do projeto: o caminho para trocar de projeto num
// clique, como a caixa de entrada de um e-mail. Enxuta de propósito — duas
// linhas por projeto (o nome e o próximo passo). As contagens, as pílulas e o
// formulário de criar com os seis modelos que ficavam aqui transformavam a
// lista numa parede de texto; o que pede atenção agora mora no Início, e
// criar é um botão que abre um diálogo.

function LinhaDoProjeto({ projeto, onAbrir, selecionado }) {
  const rotina = projeto.tipo === 'rotina'
  let segunda = null
  if (projeto.proximaAcao) segunda = <span className="projeto-linha-acao">{projeto.proximaAcao.title}</span>
  else if (projeto.semProximaAcao) segunda = <span className="projeto-linha-acao is-aviso">sem próxima ação</span>
  else if (projeto.implicito) segunda = <span className="projeto-linha-acao is-apagada">sem ficha</span>
  else if (rotina && projeto.situacao === 'ativo') segunda = <span className="projeto-linha-acao is-apagada">pauta vazia</span>

  return (
    <button
      type="button"
      className={`projeto-linha${selecionado ? ' is-selecionado' : ''}`}
      aria-current={selecionado ? 'page' : undefined}
      onClick={() => onAbrir(projeto.id)}
    >
      <span className="projeto-linha-topo">
        <span className="projeto-linha-nome">{projeto.nome}</span>
        {projeto.atrasadas > 0 && projeto.situacao === 'ativo' && (
          <span
            className="projeto-linha-atraso"
            title={`${projeto.atrasadas} ${projeto.atrasadas === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}`}
            aria-label={`${projeto.atrasadas} ${projeto.atrasadas === 1 ? 'atrasada' : 'atrasadas'}`}
          >
            {projeto.atrasadas}
          </span>
        )}
      </span>
      {segunda}
    </button>
  )
}

function Grupo({ titulo, itens, abertoId, onAbrir, recolhido = false }) {
  if (itens.length === 0) return null
  const linhas = (
    <div className="projetos-lista">
      {itens.map((p) => (
        <LinhaDoProjeto key={p.id} projeto={p} onAbrir={onAbrir} selecionado={p.id === abertoId} />
      ))}
    </div>
  )
  if (!recolhido) {
    return (
      <section className="projetos-grupo">
        <h3 className="projetos-secao">{titulo}</h3>
        {linhas}
      </section>
    )
  }
  // Recolhido, mas aberto quando o projeto da tela está lá dentro: a marca
  // de "este é o aberto" não pode sumir dentro de um grupo fechado.
  return (
    <details className="projetos-grupo projetos-recolhido" open={itens.some((p) => p.id === abertoId) || undefined}>
      <summary className="projetos-secao">
        {titulo} ({itens.length})
      </summary>
      {linhas}
    </details>
  )
}

export default function ListaDeProjetos({ lista, abertoId, onAbrir, onNovo, aviso }) {
  const ativos = lista.filter((p) => p.situacao === 'ativo')
  return (
    <nav className="projetos-nav" aria-label="Projetos">
      <button type="button" className="primary projetos-novo-botao" onClick={onNovo}>
        + Novo projeto
      </button>
      {aviso && (
        <p className="muted t-label" role="status">
          {aviso}
        </p>
      )}
      <button
        type="button"
        className={`projetos-inicio${abertoId ? '' : ' is-selecionado'}`}
        aria-current={abertoId ? undefined : 'page'}
        onClick={() => onAbrir(null)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 11 12 4l8 7" />
          <path d="M6 10v9h12v-9" />
        </svg>
        Início
      </button>
      <Grupo titulo="Em andamento" itens={ativos.filter((p) => p.tipo !== 'rotina')} abertoId={abertoId} onAbrir={onAbrir} />
      {/* Rotina ativa tem grupo próprio: misturada aos projetos, ela parecia
          um projeto que nunca anda. */}
      <Grupo titulo="Rotinas" itens={ativos.filter((p) => p.tipo === 'rotina')} abertoId={abertoId} onAbrir={onAbrir} />
      <Grupo titulo="Pausados" itens={lista.filter((p) => p.situacao === 'pausado')} abertoId={abertoId} onAbrir={onAbrir} recolhido />
      {/* Concluído não some — é o histórico dos casos —, mas também não
          disputa atenção com o que ainda está andando. O concluído com
          pendências é cobrado no Início, não abrindo este grupo sozinho. */}
      <Grupo titulo="Concluídos" itens={lista.filter((p) => p.situacao === 'concluido')} abertoId={abertoId} onAbrir={onAbrir} recolhido />
    </nav>
  )
}
