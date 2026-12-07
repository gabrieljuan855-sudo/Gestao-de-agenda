import { useState } from 'react'
import Modal from '../Modal.jsx'
import { SITUACOES, TIPOS } from '../../lib/projetos.js'

// Nome, tipo, situação, prazo, IA: decide-se uma vez e quase nunca se mexe.
// Por isso moram num diálogo atrás do botão "Configurar", e não na página —
// lá eles disputavam a atenção com o que faz o projeto andar.
export default function ConfigurarProjeto({ projeto, pendentes = 0, onSalvar, onFechar }) {
  const [nome, setNome] = useState(projeto.nome)
  const [resultado, setResultado] = useState(projeto.resultado || '')
  const [situacao, setSituacao] = useState(projeto.situacao)
  const [tipo, setTipo] = useState(projeto.tipo || 'projeto')
  const [prazo, setPrazo] = useState(projeto.prazo || '')
  const [semIA, setSemIA] = useState(Boolean(projeto.semIA))

  function salvar(e) {
    e.preventDefault()
    onSalvar({ id: projeto.id, nome: nome.trim() || projeto.id, resultado, situacao, tipo, prazo: prazo || null, semIA })
    onFechar()
  }

  return (
    <Modal title="Configurar projeto" onClose={onFechar}>
      <form className="projeto-ficha" onSubmit={salvar}>
        <label className="field">
          <span>Nome</span>
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        {/* Sem um "pronto" descrito, o projeto nunca termina — só vai
            sendo abandonado. Rotina não termina: pergunta-se para que serve. */}
        <label className="field">
          <span>{tipo === 'rotina' ? 'Para que serve' : 'Como sei que terminou'}</span>
          <textarea rows={2} value={resultado} onChange={(e) => setResultado(e.target.value)} />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Situação</span>
            <select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
              {SITUACOES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Prazo</span>
            <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </label>
        </div>
        {situacao === 'concluido' && pendentes > 0 && (
          <div className="form-error" role="status">
            Ainda há {pendentes} {pendentes === 1 ? 'tarefa pendente' : 'tarefas pendentes'} neste projeto. Conclua ou mova
            antes, ou elas ficam penduradas num projeto encerrado.
          </div>
        )}
        <label className="field">
          <span>Tipo</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        {/* Caso atendido, com nomes e situações: a pessoa decide se aquilo
            pode ir para a IA. Marcado, o assistente some deste projeto. */}
        <label className="entrada-dia-inteiro">
          <input type="checkbox" checked={semIA} onChange={(e) => setSemIA(e.target.checked)} />
          Não usar IA neste projeto
        </label>
        <div className="modal-actions">
          <span className="muted t-label">#{projeto.id}</span>
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button type="submit" className="primary">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
