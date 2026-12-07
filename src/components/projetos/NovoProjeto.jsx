import { useState } from 'react'
import Modal from '../Modal.jsx'
import { MODELOS, acharModelo } from '../../lib/modelosDeProjeto.js'

// Criar projeto é raro; ficava aberto o tempo todo no alto da lista, com os
// seis modelos, empurrando os projetos para baixo. Agora é um diálogo.
export default function NovoProjeto({ onCriar, onFechar }) {
  const [nome, setNome] = useState('')
  const [modelo, setModelo] = useState('')
  const escolhido = acharModelo(modelo)

  function criar(e) {
    e.preventDefault()
    if (!nome.trim()) return
    if (onCriar(nome, modelo)) onFechar()
  }

  return (
    <Modal title="Novo projeto" onClose={onFechar}>
      <form onSubmit={criar}>
        <label className="field">
          <span>Nome</span>
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Caso Silva, POP Acolhimento" autoFocus />
        </label>
        <div className="field">
          <span>Começar de um modelo</span>
          {/* Chips de escolha do MD3: um modelo entre seis, ou nenhum. */}
          <div className="projetos-modelos" role="radiogroup" aria-label="Modelo do projeto">
            {[{ id: '', rotulo: 'Em branco' }, ...MODELOS].map((m) => (
              <button
                key={m.id || 'branco'}
                type="button"
                role="radio"
                aria-checked={modelo === m.id}
                className={`pill pill-filtro${modelo === m.id ? ' is-escolhido' : ''}`}
                onClick={() => setModelo(m.id)}
              >
                {m.rotulo}
              </button>
            ))}
          </div>
          {escolhido && (
            <p className="muted t-label projetos-modelo-dica">
              {escolhido.dica} Cria a ficha, {escolhido.tarefas.length} próximas ações, {escolhido.marcos.length} marcos
              {escolhido.nota ? ', uma anotação-base' : ''} e a pasta no Drive.
            </p>
          )}
        </div>
        <div className="modal-actions">
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" className="primary" disabled={!nome.trim()}>
            Criar
          </button>
        </div>
      </form>
    </Modal>
  )
}
