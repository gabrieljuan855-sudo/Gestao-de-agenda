import { useEffect, useRef, useState } from 'react'
import { LIMITE_ONDE_PAREI, registrarOndeParei, haQuantoTempo } from '../../lib/projetos.js'

// "Onde parei": o bilhete para a próxima vez (a ponte de Hemingway, do
// Building a Second Brain). É a primeira coisa da página do projeto porque é
// a pergunta de quem volta a ele: em que pé eu deixei isto? Fica sempre
// editável, como um papel na mesa — escrever não pode custar um clique em
// "editar" —, e grava ao sair do campo.
export default function OndeParei({ projeto, onSalvar }) {
  const salvo = projeto.ondeParei?.texto || ''
  const [texto, setTexto] = useState(salvo)
  const [focado, setFocado] = useState(false)
  const campo = useRef(null)

  // O bilhete pode chegar de outro aparelho (ou do Claude, pelo conector)
  // com a página aberta: atualiza, a menos que a pessoa esteja escrevendo.
  useEffect(() => {
    if (!focado) setTexto(salvo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salvo])

  // O campo cresce com o texto, em vez de virar uma caixinha com rolagem.
  useEffect(() => {
    const el = campo.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [texto])

  function gravar() {
    setFocado(false)
    if (texto.trim() === salvo) return
    onSalvar({ id: projeto.id, ondeParei: registrarOndeParei(texto) })
  }

  const quando = projeto.ondeParei?.em ? haQuantoTempo(projeto.ondeParei.em) : ''

  return (
    <section className={`onde-parei${salvo ? '' : ' is-vazio'}`}>
      <div className="onde-parei-cabeca">
        <label htmlFor={`onde-parei-${projeto.id}`} className="onde-parei-rotulo">
          Onde parei
        </label>
        {quando && !focado && <span className="muted t-label-sm">escrito {quando}</span>}
        {focado && <span className="muted t-label-sm">grava ao sair do campo</span>}
      </div>
      <textarea
        id={`onde-parei-${projeto.id}`}
        ref={campo}
        rows={2}
        maxLength={LIMITE_ONDE_PAREI}
        value={texto}
        onFocus={() => setFocado(true)}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={gravar}
        onKeyDown={(e) => {
          // Ctrl/Cmd+Enter grava sem sair procurando onde clicar.
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.blur()
        }}
        placeholder="Antes de sair, escreva onde parou e qual é o próximo passo. É a primeira coisa que você vai ler quando voltar."
      />
    </section>
  )
}
