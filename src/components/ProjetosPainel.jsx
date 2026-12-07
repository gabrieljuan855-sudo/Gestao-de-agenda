import { useState } from 'react'
import Banner from './Banner.jsx'
import ListaDeProjetos from './projetos/ListaDeProjetos.jsx'
import NovoProjeto from './projetos/NovoProjeto.jsx'
import InicioDosProjetos from './projetos/InicioDosProjetos.jsx'
import PaginaDoProjeto from './projetos/PaginaDoProjeto.jsx'
import { pastaDoProjeto } from '../lib/googleApi.js'
import { permissaoDosArquivos } from '../lib/googleAuth.js'
import { aplicarModelo } from '../lib/modelosDeProjeto.js'
import { novoProjeto } from '../lib/projetos.js'

// A tela de Projetos: a lista ao lado e, no espaço maior, o projeto aberto —
// ou o Início dos projetos, quando nenhum está. É uma tela do app como a
// Agenda (ver o destino "projetos" do trilho em App.jsx), não mais uma janela
// por cima dela. Com largura (computador), lista e projeto ficam lado a lado,
// como uma caixa de e-mail: trocar de projeto é um clique. Sem largura
// (celular), um de cada vez — quem decide é o CSS.
//
// Qual projeto está aberto vem de fora (`abertoId`/`onAbrir`): mora no
// endereço da página, para o voltar do navegador e os atalhos chegarem até ele.
export default function ProjetosPainel({ lista, projetosState, tasks, notes, ids, abertoId, onAbrir, ...acoes }) {
  const aberto = lista.find((p) => p.id === abertoId)
  const [criando, setCriando] = useState(false)
  const [avisoDoModelo, setAvisoDoModelo] = useState(null)

  function criar(nome, modeloId) {
    const ficha = novoProjeto(nome)
    if (!ficha) return null
    // Nome que dá numa etiqueta já existente abre o projeto que já existe,
    // em vez de sobrescrever a ficha dele com uma em branco (ou com um modelo).
    if (lista.some((p) => p.id === ficha.id && !p.implicito)) {
      setAvisoDoModelo(`Já existe o projeto "${ficha.nome}"; ele foi aberto${modeloId ? ' sem aplicar o modelo' : ''}.`)
      onAbrir(ficha.id)
      return ficha.id
    }
    if (!modeloId) {
      projetosState.salvarProjeto(ficha)
      onAbrir(ficha.id)
      return ficha.id
    }
    const pronto = aplicarModelo(modeloId, nome)
    projetosState.salvarProjeto(pronto.ficha)
    // A anotação já, no clique: createNote grava sobre a lista de notas
    // deste instante, e depois das esperas pelo Google ela estaria velha.
    if (pronto.nota) acoes.onSalvarAnotacao(pronto.ficha.id, pronto.nota)
    criarDoModelo(pronto)
    onAbrir(pronto.ficha.id)
    return pronto.ficha.id
  }

  // A ficha aparece na hora; tarefas, anotação e pasta vêm em seguida, uma
  // de cada vez (em paralelo, o Google Tasks recusa parte dos pedidos).
  async function criarDoModelo({ ficha, tarefas }) {
    setAvisoDoModelo(`Criando "${ficha.nome}" a partir do modelo…`)
    const falhas = []
    for (const t of tarefas) {
      try {
        await acoes.onCreateTask({ ...t, tasklistId: ids.idProximas || '@default' })
      } catch {
        falhas.push(`a tarefa "${t.title}"`)
      }
    }
    if (permissaoDosArquivos() !== false) {
      try {
        const { pasta } = await pastaDoProjeto(ficha)
        projetosState.salvarProjeto({ id: ficha.id, pasta })
      } catch {
        falhas.push('a pasta no Drive (ela é criada no primeiro arquivo enviado)')
      }
    }
    setAvisoDoModelo(falhas.length ? `"${ficha.nome}" criado, mas não deu para criar ${falhas.join(' e ')}.` : null)
  }

  return (
    <>
      {projetosState.error && (
        <Banner tone="warning" actionLabel="✕" onAction={projetosState.dismissError}>
          {projetosState.error}
        </Banner>
      )}
      <div className={`projetos-tela${aberto ? ' tem-aberto' : ''}`}>
        <aside className="projetos-mestre">
          <ListaDeProjetos lista={lista} abertoId={aberto?.id} onAbrir={onAbrir} onNovo={() => setCriando(true)} aviso={avisoDoModelo} />
        </aside>
        <div className="projetos-detalhe">
          {aberto ? (
            <PaginaDoProjeto
              key={aberto.id}
              projeto={aberto}
              tasks={tasks}
              notes={notes}
              ids={ids}
              onVoltar={() => onAbrir(null)}
              onSalvar={projetosState.salvarProjeto}
              {...acoes}
            />
          ) : (
            <InicioDosProjetos lista={lista} tasks={tasks} onAbrir={onAbrir} onEditarTarefa={acoes.onEditarTarefa} onNovo={() => setCriando(true)} />
          )}
        </div>
      </div>
      {criando && <NovoProjeto onCriar={criar} onFechar={() => setCriando(false)} />}
    </>
  )
}
