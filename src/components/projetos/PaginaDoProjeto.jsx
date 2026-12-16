import { useState } from 'react'
import Banner from '../Banner.jsx'
import ConfirmDialog from '../ConfirmDialog.jsx'
import AssistenteDoProjeto from '../AssistenteDoProjeto.jsx'
import ConfigurarProjeto from './ConfigurarProjeto.jsx'
import OndeParei from './OndeParei.jsx'
import { ArquivosDoProjeto, CapturaNoProjeto, LinhaDeTarefa, Marcos, VincularCompromisso, rotuloDaOrigem, useCompromissos, useConcluidas } from './partes.jsx'
import { dataCurta, quandoDoEvento, hojeIso, semEtiqueta, tituloDaNota } from './formato.js'
import { isOverdueTask } from '../../lib/tasks.js'
import { eventStart } from '../../lib/events.js'
import { PROJETOS_IA_LIGADA } from '../../lib/aiCooldown.js'
import { textoSemFormato } from '../../lib/notasFormatacao.js'
import {
  SITUACOES,
  pareceIdeia,
  tarefasDoProjeto,
  proximoMarco,
  linhaDoTempoDoProjeto,
  juntarConcluidas,
  trechoDaAnotacao,
  faltaParaOPrazo,
} from '../../lib/projetos.js'

const HISTORICO_INICIAL = 6
// No Início do projeto, a fila de tarefas mostra o bastante para saber o que
// vem; o resto está a um clique, na aba Tarefas.
const NA_FILA = 8
const RECENTES = 3

function dataDoHistorico(d) {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

function IconeConcluir() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="4 12 9 17 20 6" />
    </svg>
  )
}

// Um bloco da coluna ao lado: título, um "ver tudo" que leva à aba, e o
// conteúdo. Some quando não tem nada — página de projeto novo é calma.
function Bloco({ titulo, acao, children }) {
  return (
    <section className="projeto-bloco">
      <div className="projeto-secao-cabeca">
        <h3 className="projetos-secao">{titulo}</h3>
        {acao}
      </div>
      {children}
    </section>
  )
}

// A página do projeto é a mesa de trabalho dele: o bilhete de onde parei, o
// próximo passo e a fila do que fazer, e ao lado o que dá contexto (aonde se
// quer chegar, a agenda, as notas, os arquivos). Antes o Resumo mostrava
// contadores (16, 5, 14, 0) e uma ficha, e o trabalho de verdade ficava
// atrás de outras cinco abas.
export default function PaginaDoProjeto({
  projeto,
  tasks,
  notes,
  ids,
  onVoltar,
  onSalvar,
  onEditarTarefa,
  onConcluirTarefa,
  onAbrirNota,
  onNovaNota,
  onCreateEvent,
  onCreateTask,
  onAtualizarTarefa,
  onSalvarAnotacao,
  buscarEventos,
  buscarConcluidas,
  onEditarEvento,
  onVincularEvento,
}) {
  const grupos = tarefasDoProjeto(tasks, projeto.id, ids)
  const anotacoes = notes
    .filter((n) => n.projeto === projeto.id)
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
  const [versaoEventos, setVersaoEventos] = useState(0)
  const [configurando, setConfigurando] = useState(false)
  const [concluindoPendencias, setConcluindoPendencias] = useState(false)
  const [historicoTodo, setHistoricoTodo] = useState(false)
  const [compromissosTodos, setCompromissosTodos] = useState(false)
  const [vinculando, setVinculando] = useState(false)
  const [resultadoInteiro, setResultadoInteiro] = useState(false)
  const [assistenteAberto, setAssistenteAberto] = useState(false)
  const eventos = useCompromissos(projeto.id, buscarEventos, versaoEventos)
  const [concluidasBuscadas, setConcluidasBuscadas] = useConcluidas(buscarConcluidas)
  const rotina = projeto.tipo === 'rotina'
  const arquivos = projeto.arquivos || []

  // Uma lista só do que falta, na ordem de importância; de que lista cada
  // uma vem aparece como etiqueta discreta, em vez de cinco subtítulos.
  const aFazer = ['proximas', 'aguardando', 'entrada', 'outras', 'algumDia'].flatMap((g) =>
    grupos[g].map((t) => ({ task: t, origem: rotuloDaOrigem(g, t) }))
  )
  // Na fila do Início, a próxima ação não se repete (ela já está em
  // destaque logo acima) e as atrasadas vêm primeiro.
  const naFila = aFazer
    .filter(({ task }) => task.id !== projeto.proximaAcao?.id)
    .sort((a, b) => Number(isOverdueTask(b.task)) - Number(isOverdueTask(a.task)))

  const agora = new Date()
  const proximos = (eventos || []).filter((ev) => eventStart(ev) >= agora)
  const passados = (eventos || []).filter((ev) => eventStart(ev) < agora).reverse()
  const concluidasDoProjeto = juntarConcluidas(grupos.concluidas, concluidasBuscadas.filter((t) => t.projeto === projeto.id)).sort(
    (a, b) => new Date(b.completed || 0) - new Date(a.completed || 0)
  )
  const linhaDoTempo = linhaDoTempoDoProjeto(
    { projeto, concluidas: concluidasDoProjeto, eventosPassados: passados, notas: anotacoes },
    eventStart
  )

  const marcos = projeto.marcos || []
  const marco = proximoMarco(marcos, hojeIso())
  const situacao = SITUACOES.find((x) => x.id === projeto.situacao)?.label
  const assistenteDisponivel = PROJETOS_IA_LIGADA && !projeto.semIA

  // A aba aberta é a única coisa da página que não vem do projeto: começa
  // sempre no Início, que é a resposta para "em que pé está".
  const [aba, setAba] = useState('inicio')
  const abas = [
    { id: 'inicio', rotulo: 'Início' },
    { id: 'tarefas', rotulo: 'Tarefas', contagem: aFazer.length },
    { id: 'anotacoes', rotulo: 'Anotações', contagem: anotacoes.length },
    { id: 'arquivos', rotulo: 'Arquivos', contagem: arquivos.length },
    { id: 'linha', rotulo: 'Linha do tempo' },
  ]

  function abrirDaLinha(h) {
    if (h.tipo === 'tarefa') onEditarTarefa(h.item)
    else if (h.tipo === 'compromisso') onEditarEvento(h.item)
    else if (h.tipo === 'nota') onAbrirNota(h.item.id)
    else if (h.tipo === 'arquivo') window.open(h.item.url, '_blank', 'noopener,noreferrer')
  }

  const linhaDoEvento = (ev) => (
    <button key={`${ev.calendarId}-${ev.id}`} type="button" className="projeto-evento" onClick={() => onEditarEvento(ev)}>
      <span className="projeto-evento-quando">{quandoDoEvento(ev)}</span>
      <span className="projeto-evento-titulo">{semEtiqueta(ev.summary, projeto.id)}</span>
    </button>
  )

  async function concluir(task) {
    await onConcluirTarefa(task)
    // Aparece em "Concluídas" na hora, sem esperar uma nova busca.
    setConcluidasBuscadas((l) => [{ ...task, status: 'completed', completed: new Date().toISOString() }, ...l])
  }

  // Uma de cada vez, na ordem: em paralelo, o Google Tasks recusa parte das
  // gravações por excesso de pedidos e algumas ficariam para trás.
  async function concluirPendencias() {
    setConcluindoPendencias(false)
    for (const { task } of aFazer) await concluir(task)
  }

  const destaque = projeto.proximaAcao ? (
    <div className="projeto-destaque">
      <div className="projeto-destaque-linha">
        <div className="projeto-destaque-corpo">
          <span className="t-label-sm">{rotina ? 'Próximo item da pauta' : 'Próxima ação'}</span>
          <button type="button" className="titulo-botao projeto-destaque-texto" onClick={() => onEditarTarefa(projeto.proximaAcao)}>
            {projeto.proximaAcao.title}
          </button>
          {projeto.proximaAcao.due && (
            <span className={`t-label-sm${isOverdueTask(projeto.proximaAcao) ? ' projeto-destaque-atrasada' : ' muted'}`}>
              {isOverdueTask(projeto.proximaAcao) ? 'atrasada · ' : 'prazo '}
              {dataCurta(projeto.proximaAcao.due)}
            </span>
          )}
        </div>
        <button type="button" className="icon-btn" aria-label="Concluir a próxima ação" title="Concluir" onClick={() => concluir(projeto.proximaAcao)}>
          <IconeConcluir />
        </button>
      </div>
      {/* Uma "ação" do tamanho de um parágrafo é uma ideia inteira:
          quem lê não sabe por onde começar. */}
      {pareceIdeia(projeto.proximaAcao.title) && (
        <div className="projeto-aviso-ideia">
          <span>Parece uma ideia, não um passo.</span>
          <button type="button" onClick={() => onEditarTarefa(projeto.proximaAcao)}>
            Reescrever
          </button>
        </div>
      )}
    </div>
  ) : projeto.semProximaAcao ? (
    <div className="projeto-destaque is-vazio">
      <span className="t-label-sm">Próxima ação</span>
      <strong className="projeto-destaque-texto">Nenhuma. Qual é o próximo passo?</strong>
    </div>
  ) : null

  const captura = (
    <CapturaNoProjeto
      projetoId={projeto.id}
      idProximas={ids.idProximas}
      onCreateEvent={async (preview) => {
        const r = await onCreateEvent(preview)
        setVersaoEventos((v) => v + 1)
        return r
      }}
      onCreateTask={onCreateTask}
    />
  )

  // Situação · prazo · marco: o "em que pé" numa linha, logo abaixo do nome.
  const subtitulo = [
    projeto.situacao !== 'ativo' ? situacao : rotina ? 'Rotina' : null,
    projeto.prazo ? `prazo ${dataCurta(projeto.prazo)} · ${faltaParaOPrazo(projeto.prazo)}` : null,
  ].filter(Boolean)

  return (
    <div className="projeto-pagina">
      <header className="projeto-topo">
        {/* Só no celular: no computador a lista fica ao lado e já é o caminho
            de volta. */}
        <button type="button" className="projeto-voltar" onClick={onVoltar} aria-label="Voltar para o início dos projetos">
          ← Projetos
        </button>
        <div className="projeto-topo-texto">
          <h2 className="t-headline projeto-titulo">{projeto.nome}</h2>
          {(subtitulo.length > 0 || marco) && (
            <p className="projeto-subtitulo">
              {subtitulo.join(' · ')}
              {marco && (
                <span className={`projeto-subtitulo-marco${marco.atrasado ? ' is-atrasado' : ''}`}>
                  {subtitulo.length > 0 && ' · '}◆ {marco.titulo}
                  {marco.data && ` · ${marco.atrasado ? 'venceu ' : ''}${dataCurta(marco.data)}`}
                </span>
              )}
            </p>
          )}
        </div>
        <div className="projeto-topo-acoes">
          {assistenteDisponivel && (
            <button
              type="button"
              className={assistenteAberto ? 'is-ativo' : undefined}
              aria-pressed={assistenteAberto}
              onClick={() => setAssistenteAberto((v) => !v)}
            >
              ✦ Assistente
            </button>
          )}
          {projeto.pasta?.url && (
            <a className="botao-icone" href={projeto.pasta.url} target="_blank" rel="noopener noreferrer" title="Abrir a pasta no Drive" aria-label="Abrir a pasta no Drive">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
              </svg>
            </a>
          )}
          <button type="button" onClick={() => setConfigurando(true)}>
            Configurar
          </button>
        </div>
      </header>

      {/* O que está incoerente vem antes de tudo: é o que faz a lista de
          projetos mentir sobre o que está em andamento. */}
      {projeto.implicito && (
        <Banner tone="info" actionLabel="Criar a ficha" onAction={() => onSalvar({ id: projeto.id, nome: projeto.nome })}>
          Este projeto existe só como etiqueta nas tarefas. A ficha dá a ele situação, resultado esperado e pasta de arquivos.
        </Banner>
      )}
      {projeto.concluidoComPendencias && (
        <Banner tone="warning" actionLabel="Reabrir o projeto" onAction={() => onSalvar({ id: projeto.id, situacao: 'ativo' })}>
          Marcado como concluído, mas ainda tem {aFazer.length} {aFazer.length === 1 ? 'tarefa pendente' : 'tarefas pendentes'}. Ou o
          projeto não terminou, ou elas ficaram esquecidas.{' '}
          <button type="button" className="link-btn" onClick={() => setConcluindoPendencias(true)}>
            Concluir as pendências
          </button>
        </Banner>
      )}

      {/* A IA fica atrás de um botão do cabeçalho: os três botões dela no fim
          do Resumo eram mais uma coisa para ler a cada visita. */}
      {assistenteDisponivel && assistenteAberto && (
        <div className="projeto-assistente">
          <AssistenteDoProjeto
            projeto={projeto}
            grupos={grupos}
            anotacoes={anotacoes}
            contextos={[...new Set(tasks.map((t) => t.contexto).filter(Boolean))]}
            idProximas={ids.idProximas}
            onCreateTask={onCreateTask}
            onSalvar={onSalvar}
            onAtualizarTarefa={onAtualizarTarefa}
            onSalvarAnotacao={onSalvarAnotacao}
            onAbrirNota={onAbrirNota}
          />
        </div>
      )}

      {/* Primary tabs do MD3: cinco visões do mesmo projeto, uma de cada vez.
          Compromissos deixou de ser aba: os próximos estão no Início e os
          que passaram, na Linha do tempo. */}
      <div className="projeto-abas" role="tablist" aria-label="Partes do projeto">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`projeto-aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`projeto-painel-${a.id}`}
            className={`projeto-aba${aba === a.id ? ' is-ativa' : ''}`}
            onClick={() => setAba(a.id)}
          >
            {a.rotulo}
            {a.contagem > 0 && <span className="projeto-aba-contagem">{a.contagem}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`projeto-painel-${aba}`} aria-labelledby={`projeto-aba-${aba}`} className="projeto-painel">
        {aba === 'inicio' && (
          <div className="projeto-colunas">
            <div className="projeto-coluna">
              <OndeParei projeto={projeto} onSalvar={onSalvar} />
              {destaque}
              {captura}
              {naFila.length > 0 && (
                <Bloco
                  titulo={`${rotina ? 'Na pauta' : 'A fazer'} · ${naFila.length}`}
                  acao={
                    naFila.length > NA_FILA && (
                      <button type="button" className="link-btn" onClick={() => setAba('tarefas')}>
                        Ver todas
                      </button>
                    )
                  }
                >
                  <div className="aguardando-lista">
                    {naFila.slice(0, NA_FILA).map(({ task, origem }) => (
                      <LinhaDeTarefa key={task.id} task={task} origem={origem} onEditar={onEditarTarefa} onConcluir={concluir} />
                    ))}
                  </div>
                </Bloco>
              )}
            </div>

            <aside className="projeto-coluna projeto-lateral" aria-label="Contexto do projeto">
              <Bloco titulo={rotina ? 'Para que serve' : 'Aonde quero chegar'}>
                {projeto.resultado?.trim() ? (
                  <button
                    type="button"
                    className={`projeto-resultado${resultadoInteiro ? ' is-inteiro' : ''}`}
                    onClick={() => setResultadoInteiro((v) => !v)}
                    title={resultadoInteiro ? 'Mostrar menos' : 'Mostrar tudo'}
                  >
                    {projeto.resultado.trim()}
                  </button>
                ) : (
                  <button type="button" className="link-btn projeto-mais" onClick={() => setConfigurando(true)}>
                    {rotina ? 'Dizer para que serve' : 'Definir como se sabe que terminou'}
                  </button>
                )}
              </Bloco>

              {!rotina && (
                <Bloco titulo={marcos.length ? `Marcos · ${marcos.filter((m) => m.feito).length} de ${marcos.length}` : 'Marcos'}>
                  <Marcos projeto={projeto} onSalvar={onSalvar} />
                </Bloco>
              )}

              {/* Sempre à vista (mesmo vazio) porque é daqui que se traz um
                  compromisso que já existe na agenda para o projeto. */}
              <Bloco
                titulo={proximos.length ? `Compromissos · ${proximos.length}` : 'Compromissos'}
                acao={
                  <span className="projeto-acoes-bloco">
                    {proximos.length > RECENTES && (
                      <button type="button" className="link-btn" onClick={() => setCompromissosTodos((v) => !v)}>
                        {compromissosTodos ? 'Mostrar menos' : 'Ver todos'}
                      </button>
                    )}
                    {onVincularEvento && !vinculando && (
                      <button type="button" className="link-btn" onClick={() => setVinculando(true)}>
                        + Vincular
                      </button>
                    )}
                  </span>
                }
              >
                {vinculando && (
                  <VincularCompromisso
                    projetoId={projeto.id}
                    buscarEventos={buscarEventos}
                    onVincular={onVincularEvento}
                    onFechar={(vinculou) => {
                      setVinculando(false)
                      if (vinculou) setVersaoEventos((v) => v + 1)
                    }}
                  />
                )}
                {proximos.length > 0 ? (
                  <div className="aguardando-lista">{proximos.slice(0, compromissosTodos ? undefined : RECENTES).map(linhaDoEvento)}</div>
                ) : (
                  !vinculando && <p className="muted projeto-vazio">Nada marcado. Traga um compromisso da agenda com “Vincular”.</p>
                )}
              </Bloco>

              <Bloco
                titulo="Anotações"
                acao={
                  <button type="button" className="link-btn" onClick={() => onNovaNota(projeto.id)}>
                    + Nova
                  </button>
                }
              >
                {anotacoes.length === 0 ? (
                  <p className="muted projeto-vazio">Registros, atas e combinados do projeto ficam aqui.</p>
                ) : (
                  <div className="projeto-recentes">
                    {anotacoes.slice(0, RECENTES).map((n) => (
                      <button key={n.id} type="button" className="projeto-recente" onClick={() => onAbrirNota(n.id)}>
                        <span className="projeto-recente-titulo">{tituloDaNota(n)}</span>
                        <span className="projeto-evento-quando">{dataCurta(n.updatedAt)}</span>
                      </button>
                    ))}
                    {anotacoes.length > RECENTES && (
                      <button type="button" className="link-btn projeto-mais" onClick={() => setAba('anotacoes')}>
                        Ver todas ({anotacoes.length})
                      </button>
                    )}
                  </div>
                )}
              </Bloco>

              {arquivos.length > 0 && (
                <Bloco
                  titulo="Arquivos"
                  acao={
                    <button type="button" className="link-btn" onClick={() => setAba('arquivos')}>
                      {arquivos.length > RECENTES ? `Ver todos (${arquivos.length})` : 'Abrir'}
                    </button>
                  }
                >
                  <div className="projeto-recentes">
                    {[...arquivos]
                      .sort((a, b) => new Date(b.adicionadoEm || 0) - new Date(a.adicionadoEm || 0))
                      .slice(0, RECENTES)
                      .map((a) => (
                        <a key={a.id} className="projeto-recente" href={a.url} target="_blank" rel="noopener noreferrer">
                          <span className="projeto-recente-titulo">{a.nome}</span>
                          {a.adicionadoEm && <span className="projeto-evento-quando">{dataCurta(a.adicionadoEm)}</span>}
                        </a>
                      ))}
                  </div>
                </Bloco>
              )}
            </aside>
          </div>
        )}

        {aba === 'tarefas' && (
          <>
            {captura}
            <section>
              <h3 className="projetos-secao">
                {rotina ? 'Pauta' : 'A fazer'} · {aFazer.length}
              </h3>
              {aFazer.length === 0 ? (
                <p className="muted projeto-vazio">Nada pendente. Escreva acima a próxima ação.</p>
              ) : (
                <div className="aguardando-lista">
                  {aFazer.map(({ task, origem }) => (
                    <LinhaDeTarefa key={task.id} task={task} origem={origem} onEditar={onEditarTarefa} onConcluir={concluir} />
                  ))}
                </div>
              )}
            </section>
            <section>
              <h3 className="projetos-secao">Concluídas · {concluidasDoProjeto.length}</h3>
              {concluidasDoProjeto.length === 0 ? (
                <p className="muted projeto-vazio">Nada concluído ainda.</p>
              ) : (
                <div className="aguardando-lista">
                  {concluidasDoProjeto.slice(0, historicoTodo ? undefined : HISTORICO_INICIAL).map((t) => (
                    <LinhaDeTarefa key={t.id} task={t} onEditar={onEditarTarefa} onConcluir={concluir} />
                  ))}
                </div>
              )}
              {concluidasDoProjeto.length > HISTORICO_INICIAL && (
                <button type="button" className="link-btn projeto-mais" onClick={() => setHistoricoTodo((v) => !v)}>
                  {historicoTodo ? 'Mostrar menos' : `Ver todas (${concluidasDoProjeto.length})`}
                </button>
              )}
            </section>
          </>
        )}

        {aba === 'anotacoes' && (
          <section>
            <div className="projeto-secao-cabeca">
              <h3 className="projetos-secao">Anotações · {anotacoes.length}</h3>
              <button type="button" className="link-btn" onClick={() => onNovaNota(projeto.id)}>
                + Nova anotação
              </button>
            </div>
            {anotacoes.length === 0 ? (
              <p className="muted projeto-vazio">
                Nenhuma anotação. Registros de atendimento, atas e combinados do projeto ficam aqui, ligados a ele.
              </p>
            ) : (
              <div className="projeto-notas">
                {anotacoes.map((n) => {
                  const trecho = trechoDaAnotacao(textoSemFormato(n.title?.trim() ? n.body : n.body?.trim().split('\n').slice(1).join('\n')))
                  return (
                    <button key={n.id} type="button" className="projeto-nota" onClick={() => onAbrirNota(n.id)}>
                      <span className="projeto-nota-topo">
                        <span className="projeto-nota-titulo">{tituloDaNota(n)}</span>
                        <span className="projeto-evento-quando">{dataCurta(n.updatedAt)}</span>
                      </span>
                      {trecho && <span className="projeto-nota-trecho">{trecho}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {aba === 'arquivos' && <ArquivosDoProjeto projeto={projeto} onSalvar={onSalvar} />}

        {aba === 'linha' && (
          <section>
            {linhaDoTempo.length === 0 ? (
              <p className="muted projeto-vazio">Nada aconteceu neste projeto ainda.</p>
            ) : (
              <ol className="projeto-historico projeto-linha-do-tempo">
                {linhaDoTempo.slice(0, historicoTodo ? undefined : 30).map((h) => (
                  <li key={h.id}>
                    <button type="button" className="projeto-historico-item" onClick={() => abrirDaLinha(h)}>
                      <span className="projeto-historico-data">{dataDoHistorico(h.data)}</span>
                      <span className="projeto-historico-titulo">
                        <span className="t-label-sm muted projeto-linha-rotulo">{h.rotulo}</span>
                        {semEtiqueta(h.titulo, projeto.id)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {linhaDoTempo.length > 30 && (
              <button type="button" className="link-btn projeto-mais" onClick={() => setHistoricoTodo((v) => !v)}>
                {historicoTodo ? 'Mostrar menos' : `Ver tudo (${linhaDoTempo.length})`}
              </button>
            )}
          </section>
        )}
      </div>

      {configurando && (
        <ConfigurarProjeto projeto={projeto} pendentes={aFazer.length} onSalvar={onSalvar} onFechar={() => setConfigurando(false)} />
      )}
      {concluindoPendencias && (
        <ConfirmDialog
          title="Concluir as pendências"
          message={`Marcar como feitas as ${aFazer.length} tarefas pendentes de "${projeto.nome}"? Dá para reabrir cada uma depois, nas concluídas.`}
          confirmLabel="Concluir todas"
          onConfirm={concluirPendencias}
          onCancel={() => setConcluindoPendencias(false)}
        />
      )}
    </div>
  )
}
