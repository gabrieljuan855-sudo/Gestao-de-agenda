import { useEffect, useRef, useState } from 'react'
import Anexos from '../Anexos.jsx'
import { PRIORITY_LABEL } from '../../lib/priority.js'
import { isOverdueTask } from '../../lib/tasks.js'
import { addDays } from '../../lib/dates.js'
import { parseQuickAdd, descreverQuando } from '../../lib/nlp.js'
import { construirRecorrencia } from '../../lib/recorrencia.js'
import { pastaDoProjeto } from '../../lib/googleApi.js'
import { PROJETO_PROP, adicionarMarco, alternarMarco, removerMarco, eventoDoProjeto, compromissosParaVincular } from '../../lib/projetos.js'
import { dataCurta, hojeIso, quandoDoEvento } from './formato.js'

// As peças da página do projeto que não mudaram com a reforma da tela:
// vieram de ProjetosPainel.jsx como estavam.

// Os arquivos do projeto: o componente Anexos, com a pasta do projeto no
// Drive como destino. A pasta nasce no primeiro arquivo e fica guardada na
// ficha.
export function ArquivosDoProjeto({ projeto, onSalvar }) {
  const projetoRef = useRef(projeto)
  projetoRef.current = projeto

  async function garantirPasta() {
    const { pasta, nova } = await pastaDoProjeto(projetoRef.current)
    if (nova || projetoRef.current.pasta?.id !== pasta.id) onSalvar({ id: projeto.id, pasta })
    return pasta
  }

  return (
    <Anexos
      arquivos={projeto.arquivos || []}
      onMudar={(arquivos) => onSalvar({ id: projeto.id, arquivos })}
      garantirPasta={garantirPasta}
      nomeDoNovoPadrao={projeto.nome}
      pastaUrl={projeto.pasta?.url}
    />
  )
}

// Os marcos do projeto: onde ele precisa estar, e quando. Um clique marca
// como alcançado; o que venceu sem ser alcançado fica em vermelho.
export function Marcos({ projeto, onSalvar }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState('')
  const [adicionando, setAdicionando] = useState(false)
  const marcos = projeto.marcos || []
  const hoje = hojeIso()

  function adicionar(e) {
    e.preventDefault()
    onSalvar({ id: projeto.id, marcos: adicionarMarco(marcos, { titulo, data: data || null }) })
    setTitulo('')
    setData('')
    setAdicionando(false)
  }

  return (
    <div className="projeto-marcos">
      {marcos.map((m) => {
        const atrasado = !m.feito && m.data && m.data < hoje
        return (
          <div key={m.id} className={`projeto-marco${m.feito ? ' is-feito' : ''}${atrasado ? ' is-atrasado' : ''}`}>
            <label className="projeto-marco-check">
              <input type="checkbox" checked={m.feito} onChange={() => onSalvar({ id: projeto.id, marcos: alternarMarco(marcos, m.id) })} />
              <span className="projeto-marco-titulo">{m.titulo}</span>
            </label>
            {m.data && <span className="projeto-evento-quando">{atrasado ? 'venceu ' : ''}{dataCurta(m.data)}</span>}
            <button type="button" className="icon-btn" aria-label={`Remover o marco ${m.titulo}`} title="Remover" onClick={() => onSalvar({ id: projeto.id, marcos: removerMarco(marcos, m.id) })}>
              ×
            </button>
          </div>
        )
      })}
      {adicionando ? (
        <form className="projeto-arquivo-novo" onSubmit={adicionar}>
          <input type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: diagnóstico entregue" autoFocus />
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} aria-label="Data do marco" />
          <button type="submit" disabled={!titulo.trim()}>Adicionar</button>
        </form>
      ) : (
        <button type="button" className="link-btn projeto-mais" onClick={() => setAdicionando(true)}>+ Marco</button>
      )}
    </div>
  )
}

export function LinhaDeTarefa({ task, origem, onEditar, onConcluir }) {
  const atrasada = isOverdueTask(task)
  const concluida = task.status === 'completed'
  return (
    <div
      className={`aguardando-item projeto-tarefa clicavel${atrasada ? ' is-atrasada' : ''}`}
      onClick={() => onEditar(task)}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className={`projeto-tarefa-titulo${concluida ? ' is-concluida' : ''}`}>
          <button
            type="button"
            className="titulo-botao"
            onClick={(e) => {
              e.stopPropagation()
              onEditar(task)
            }}
          >
            {task.title}
          </button>
        </div>
        <div className="muted t-label-sm">
          {!concluida && <span className={`pill ${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>}
          {origem && <span style={{ marginLeft: 8 }}>{origem}</span>}
          {task.contexto && <span style={{ marginLeft: 8 }}>@{task.contexto}</span>}
          {task.due && !concluida && (
            <span style={{ marginLeft: 8, color: atrasada ? 'var(--urgent)' : undefined }}>
              {atrasada ? 'atrasada · ' : 'prazo '}
              {dataCurta(task.due)}
            </span>
          )}
          {concluida && task.completed && <span>concluída {dataCurta(task.completed)}</span>}
        </div>
      </div>
      {!concluida && (
        <button
          type="button"
          className="icon-btn"
          aria-label="Concluir"
          title="Concluir"
          onClick={(e) => {
            e.stopPropagation()
            onConcluir(task)
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="4 12 9 17 20 6" />
          </svg>
        </button>
      )}
    </div>
  )
}

// Captura dentro do projeto: o mesmo campo único do Criar, mas o que nasce
// aqui já nasce no projeto. Com hora vira compromisso marcado com o projeto;
// sem hora vira próxima ação — a Entrada é pulada de propósito, porque quem
// escreve dentro do projeto já decidiu a que ele pertence.
export function CapturaNoProjeto({ projetoId, idProximas, onCreateEvent, onCreateTask }) {
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState(null)
  const preview = texto.trim() ? parseQuickAdd(texto.trim()) : null

  async function enviar(e) {
    e.preventDefault()
    if (!preview || enviando) return
    setEnviando(true)
    setAviso(null)
    try {
      if (preview.type === 'event') {
        await onCreateEvent({
          title: preview.title,
          start: preview.start,
          end: preview.end,
          recurrence: preview.recorrencia ? construirRecorrencia(preview.recorrencia, preview.start) : undefined,
          allDay: preview.allDay,
          extendedProperties: { private: { [PROJETO_PROP]: projetoId } },
        })
        setAviso(`Compromisso "${preview.title}" criado.`)
      } else {
        await onCreateTask({
          title: preview.title,
          priority: preview.priority,
          due: preview.due,
          contexto: preview.contexto,
          projeto: projetoId,
          tasklistId: idProximas || '@default',
        })
        setAviso(`"${preview.title}" adicionada.`)
      }
      setTexto('')
    } catch (err) {
      setAviso(`Não deu para criar: ${err.message}`)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="projeto-captura" onSubmit={enviar}>
      <div className="projetos-novo">
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Adicionar ação ou compromisso"
        />
        <button type="submit" className="primary" disabled={!preview || enviando}>
          {enviando ? 'Criando...' : 'Adicionar'}
        </button>
      </div>
      {preview && (
        <div className="muted t-label">
          {preview.type === 'event'
            ? `Vira compromisso: ${descreverQuando(preview)}`
            : `Vira próxima ação${preview.due ? ` com prazo ${preview.due.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}` : ''}`}
        </div>
      )}
      {aviso && <div className="muted t-label">{aviso}</div>}
    </form>
  )
}

// Os compromissos do projeto: dois meses para trás (o que já aconteceu no
// caso) e seis para frente. Uma janela, não a agenda inteira — buscar em
// todas as agendas é a parte cara.
export function useCompromissos(projetoId, buscarEventos, versao) {
  const [eventos, setEventos] = useState(null)
  useEffect(() => {
    let vivo = true
    const hoje = new Date()
    buscarEventos({ timeMin: addDays(hoje, -60), timeMax: addDays(hoje, 180) })
      .then((lista) => vivo && setEventos(lista.filter((ev) => eventoDoProjeto(ev, projetoId))))
      .catch(() => vivo && setEventos([]))
    return () => {
      vivo = false
    }
  }, [projetoId, buscarEventos, versao])
  return eventos
}

// Trazer para o projeto um compromisso que já está na agenda — inclusive o
// que outra pessoa marcou. Antes só dava para criar um novo já no projeto, ou
// abrir o compromisso pela agenda e escolher o projeto no editor.
export function VincularCompromisso({ projetoId, buscarEventos, onVincular, onFechar }) {
  const [eventos, setEventos] = useState(null)
  const [texto, setTexto] = useState('')
  const [vinculando, setVinculando] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    let vivo = true
    const hoje = new Date()
    buscarEventos({ timeMin: hoje, timeMax: addDays(hoje, 90) })
      .then((lista) => vivo && setEventos(lista))
      .catch(() => vivo && setEventos([]))
    return () => {
      vivo = false
    }
  }, [buscarEventos])

  const opcoes = eventos ? compromissosParaVincular(eventos, projetoId, texto) : []

  async function vincular(ev) {
    setVinculando(`${ev.calendarId}-${ev.id}`)
    setErro(null)
    try {
      await onVincular(ev, projetoId)
      onFechar(true)
    } catch {
      setErro('Não deu para vincular este compromisso.')
      setVinculando(null)
    }
  }

  return (
    <div className="vincular-compromisso">
      <input
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Procurar compromisso (próximos 90 dias)"
        aria-label="Procurar compromisso para vincular"
        autoFocus
      />
      {eventos === null ? (
        <p className="muted">Carregando a agenda…</p>
      ) : opcoes.length === 0 ? (
        <p className="muted">Nenhum compromisso encontrado.</p>
      ) : (
        <div className="vincular-lista">
          {opcoes.map((ev) => {
            const chave = `${ev.calendarId}-${ev.id}`
            return (
              <button key={chave} type="button" className="projeto-evento" disabled={Boolean(vinculando)} onClick={() => vincular(ev)}>
                <span className="projeto-evento-quando">
                  {quandoDoEvento(ev)}
                  {ev.calendarSummary ? ` · ${ev.calendarSummary}` : ''}
                </span>
                <span className="projeto-evento-titulo">{vinculando === chave ? 'Vinculando…' : ev.summary || '(sem título)'}</span>
              </button>
            )
          })}
        </div>
      )}
      {erro && <p className="muted">{erro}</p>}
      <button type="button" className="link-btn" onClick={() => onFechar(false)}>Cancelar</button>
    </div>
  )
}

// Concluídas dos últimos seis meses, buscadas para esta página: a lista geral
// só traz concluídas com o "Mostrar concluídas" ligado.
export function useConcluidas(buscarConcluidas) {
  const [lista, setLista] = useState([])
  useEffect(() => {
    if (!buscarConcluidas) return undefined
    let vivo = true
    buscarConcluidas({ completedMin: addDays(new Date(), -180) })
      .then((r) => vivo && setLista(r))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [buscarConcluidas])
  return [lista, setLista]
}

export function rotuloDaOrigem(grupo, task) {
  if (grupo === 'aguardando') return task.aguardando?.quem ? `aguardando ${task.aguardando.quem}` : 'aguardando'
  if (grupo === 'algumDia') return 'algum dia'
  if (grupo === 'entrada') return 'na Entrada'
  if (grupo === 'outras') return task.tasklistTitle || null
  return null
}
