import { useMemo } from 'react'
import { panoramaDosProjetos, precisaDeVoce, continuarDeOndeParei, haQuantoTempo } from '../../lib/projetos.js'
import { lerRecentes } from '../../lib/projetosRecentes.js'

// O Início dos Projetos: a tela de quando nenhum projeto está aberto. Antes
// era uma auditoria em sete blocos ("sem próxima ação", "esquecidos", "sem
// resultado"...) em que o mesmo projeto aparecia até quatro vezes. Agora são
// três perguntas, nesta ordem: por onde eu continuo, o que vence logo, e o
// que precisa de mim — uma linha por projeto.

function CartaoContinuar({ projeto, onAbrir }) {
  const bilhete = projeto.ondeParei?.texto
  const quando = haQuantoTempo(projeto.ultimaAtividade)
  return (
    <button type="button" className="continuar-cartao" onClick={() => onAbrir(projeto.id)}>
      <span className="continuar-nome">{projeto.nome}</span>
      {bilhete ? (
        <span className="continuar-bilhete">{bilhete}</span>
      ) : projeto.proximaAcao ? (
        <span className="continuar-acao">→ {projeto.proximaAcao.title}</span>
      ) : (
        <span className="continuar-acao is-apagada">Sem próxima ação</span>
      )}
      {quando && <span className="continuar-quando">mexido {quando}</span>}
    </button>
  )
}

export default function InicioDosProjetos({ lista, tasks, onAbrir, onEditarTarefa, onNovo }) {
  const recentes = useMemo(() => lerRecentes(), [])
  const continuar = continuarDeOndeParei(lista, recentes)
  const prazos = panoramaDosProjetos(lista, tasks).prazos
  const pedem = precisaDeVoce(lista)
  const ativos = lista.filter((p) => p.situacao === 'ativo')
  const nProjetos = ativos.filter((p) => p.tipo !== 'rotina').length
  const nRotinas = ativos.length - nProjetos

  if (lista.length === 0) {
    return (
      <div className="inicio-projetos inicio-vazio">
        <h2 className="t-headline inicio-titulo">Projetos</h2>
        <p className="muted">
          Um projeto é qualquer resultado que pede mais de uma ação. Crie um aqui, ou marque #projeto numa tarefa e ele aparece
          sozinho.
        </p>
        <div>
          <button type="button" className="primary" onClick={onNovo}>
            + Novo projeto
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="inicio-projetos">
      <header>
        <h2 className="t-headline inicio-titulo">Projetos</h2>
        <p className="muted inicio-sub">
          {nProjetos} em andamento{nRotinas > 0 && ` · ${nRotinas} ${nRotinas === 1 ? 'rotina' : 'rotinas'}`}
        </p>
      </header>

      {continuar.length > 0 && (
        <section className="inicio-bloco">
          <h3 className="projetos-secao">Continuar de onde parei</h3>
          <div className="continuar-grade">
            {continuar.map((p) => (
              <CartaoContinuar key={p.id} projeto={p} onAbrir={onAbrir} />
            ))}
          </div>
        </section>
      )}

      {prazos.length > 0 && (
        <section className="inicio-bloco">
          <h3 className="projetos-secao">Próximos 14 dias</h3>
          <div className="inicio-lista">
            {prazos.map((x, i) => (
              <button
                key={i}
                type="button"
                className="inicio-linha"
                onClick={() => (x.task && onEditarTarefa ? onEditarTarefa(x.task) : onAbrir(x.projeto.id))}
              >
                <span className="inicio-data">{x.data.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}</span>
                <span className="inicio-texto">
                  <strong>
                    {x.tipo === 'marco' && <span className="inicio-marco" aria-label="Marco">◆ </span>}
                    {x.titulo}
                  </strong>
                  <span className="muted t-label-sm">{x.projeto.nome}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="inicio-bloco">
        <h3 className="projetos-secao">{pedem.length > 0 ? `Precisa de você · ${pedem.length}` : 'Precisa de você'}</h3>
        {pedem.length === 0 ? (
          <p className="muted inicio-em-dia">Tudo andando: nenhum projeto pedindo atenção agora.</p>
        ) : (
          <div className="inicio-lista">
            {pedem.map(({ projeto, motivos }) => (
              <button key={projeto.id} type="button" className="inicio-linha inicio-pede" onClick={() => onAbrir(projeto.id)}>
                <span className="inicio-texto">
                  <strong>{projeto.nome}</strong>
                </span>
                <span className="inicio-motivos">
                  <span className={`inicio-motivo${motivos[0].tom ? ` is-${motivos[0].tom}` : ''}`}>{motivos[0].texto}</span>
                  {motivos.length > 1 && <span className="muted t-label-sm">{motivos.slice(1).map((m) => m.texto).join(' · ')}</span>}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
