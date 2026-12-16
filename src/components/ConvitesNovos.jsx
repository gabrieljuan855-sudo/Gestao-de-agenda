import { useState } from 'react'
import { quandoDoEvento } from './projetos/formato.js'
import { quemCriou, chaveDoConvite } from '../lib/convitesNovos.js'

// Cartão da tela do Dia com o que outras pessoas marcaram nas suas agendas e
// ainda espera resposta. Responder tira o compromisso daqui; "Depois" também,
// só neste aparelho — o compromisso continua na agenda como sempre.
// O título abre o editor, que é onde se vincula a um projeto.

const VISIVEIS = 3

export default function ConvitesNovos({ convites, onSetPresence, onDispensar, onAbrir }) {
  const [todos, setTodos] = useState(false)
  if (convites.length === 0) return null
  const lista = todos ? convites : convites.slice(0, VISIVEIS)

  return (
    <section className="card convites-novos" aria-label="Compromissos marcados por outras pessoas">
      <div className="look-cabeca">
        <h3 className="look-rotulo">
          {convites.length === 1 ? 'Marcaram um compromisso para você' : `Marcaram ${convites.length} compromissos para você`}
        </h3>
        {convites.length > VISIVEIS && (
          <button type="button" className="link-btn" onClick={() => setTodos((v) => !v)}>
            {todos ? 'Mostrar menos' : 'Ver todos'}
          </button>
        )}
      </div>

      <ul className="convites-lista">
        {lista.map((event) => {
          const quem = quemCriou(event)
          return (
            <li key={chaveDoConvite(event)} className="convite">
              <span className="convite-cor" style={{ background: event.calendarColor || 'var(--outline)' }} aria-hidden="true" />
              <div className="convite-corpo">
                <button type="button" className="titulo-botao convite-titulo" onClick={() => onAbrir(event)}>
                  {event.summary || '(sem título)'}
                </button>
                <span className="convite-detalhe">
                  {quandoDoEvento(event)}
                  {event.recurringEventId ? ' · repete' : ''}
                  {event.calendarSummary ? ` · ${event.calendarSummary}` : ''}
                  {quem ? ` · por ${quem}` : ''}
                </span>
                <div className="presence-row">
                  <button type="button" onClick={() => onSetPresence(event, 'vou')}>Vou</button>
                  <button type="button" onClick={() => onSetPresence(event, 'nao')}>Não vou</button>
                  <button type="button" className="link-btn" onClick={() => onDispensar(event)} title="Tirar deste cartão; o compromisso continua na agenda">
                    Depois
                  </button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
