import { useEffect, useState } from 'react'
import { toDateInput, toTimeInput, fromInputs } from '../lib/dates.js'
import { esclarecerItem } from '../lib/aiEsclarecer.js'
import { IA_DESLIGADA } from '../lib/aiCooldown.js'
import { PRIORITIES, DEFAULT_PRIORITY } from '../lib/priority.js'
import { parseQuickAdd } from '../lib/nlp.js'

// O passo que faltava entre capturar e fazer.
//
// Capturar é jogar o pensamento num lugar confiável sem pensar. Isso deixa a
// Entrada cheia de coisa crua — "escola joão vaga ligar" — que não é tarefa
// nem compromisso ainda, é só um lembrete de que existe um assunto. Decidir o
// que aquilo é dá trabalho de cabeça, e é justamente por isso que precisa ser
// um momento separado: em lote, um item por vez, com as opções na tela em vez
// de na memória.
//
// A pergunta que organiza a tela é sempre a mesma: **qual é a próxima ação
// física?** Não "o que é isso", mas "o que eu faço a seguir por causa disso".
export default function Entrada({
  itens = [],
  contextos = [],
  projetos = [],
  onProximaAcao,
  onAguardando,
  onAgendar,
  onAlgumDia,
  onReferencia,
  onConcluir,
  onExcluir,
}) {
  const [indice, setIndice] = useState(0)
  const [titulo, setTitulo] = useState('')
  const [contexto, setContexto] = useState('')
  const [novoContexto, setNovoContexto] = useState('')
  const [projeto, setProjeto] = useState('')
  const [duracao, setDuracao] = useState('')
  const [priority, setPriority] = useState(DEFAULT_PRIORITY)
  const [quem, setQuem] = useState('')
  const [data, setData] = useState('')
  const [hora, setHora] = useState('')
  const [diaInteiro, setDiaInteiro] = useState(false)
  const [dataFim, setDataFim] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)
  const [esclarecendo, setEsclarecendo] = useState(false)
  const [sugestao, setSugestao] = useState(null)
  // Qual destino está aberto. Os três blocos (próxima ação, aguardando,
  // agendar) empilhados davam mais de uma tela de altura e obrigavam a
  // rolar o painel a cada item; um seletor no alto e só os campos do
  // escolhido cabem na tela do computador sem rolagem.
  const [destino, setDestino] = useState('acao')

  const item = itens[Math.min(indice, Math.max(itens.length - 1, 0))] || null

  // Trocar de item zera tudo: os campos do anterior não podem vazar para o
  // seguinte (um "quem" esquecido criaria uma espera de outra pessoa).
  useEffect(() => {
    setTitulo(item?.title || '')
    setContexto('')
    setNovoContexto('')
    setProjeto('')
    setDuracao('')
    setPriority(DEFAULT_PRIORITY)
    setQuem('')
    // O texto do item já diz, muitas vezes, quando é: "22/10 dia inteiro",
    // "congresso 22 a 24/10", "reunião sexta 14h". O Agendar nasce preenchido
    // com o mesmo entendimento do Criar, em vez de pedir de novo o que já
    // está escrito.
    const lido = item?.title ? parseQuickAdd(item.title) : null
    const evento = lido?.type === 'event' ? lido : null
    setData(evento ? toDateInput(evento.start) : item?.due ? toDateInput(new Date(item.due)) : '')
    setHora(evento && !evento.allDay ? toTimeInput(evento.start) : '')
    setDiaInteiro(Boolean(evento?.allDay))
    setDataFim(evento?.allDay ? toDateInput(evento.end) : '')
    // Se o texto já traz dia e hora, o mais provável é agendar.
    setDestino(evento ? 'agendar' : 'acao')
    setErro(null)
    setSugestao(null)
  }, [item?.id])

  if (!item) {
    return (
      <p className="muted" style={{ fontSize: 'var(--body-sm)', margin: 0 }}>
        Vazia. Tudo que você anotou já virou alguma coisa.
      </p>
    )
  }

  const contextoFinal = (novoContexto.trim() || contexto).trim()

  async function executar(acao) {
    if (salvando) return
    setSalvando(true)
    setErro(null)
    try {
      await acao()
      // O item sai da lista sozinho na próxima carga; o índice fica onde está
      // para o seguinte assumir o lugar.
      setSugestao(null)
    } catch (err) {
      setErro(`Não deu certo: ${err.message}`)
    } finally {
      setSalvando(false)
    }
  }

  async function pedirAjuda() {
    setEsclarecendo(true)
    setErro(null)
    try {
      const proposta = await esclarecerItem(item.title || '', contextos)
      setSugestao(proposta)
      // A proposta preenche os campos, não decide nada: quem aperta o botão
      // continua sendo a pessoa.
      if (proposta.titulo) setTitulo(proposta.titulo)
      if (proposta.contexto) setContexto(proposta.contexto)
      if (proposta.quem) setQuem(proposta.quem)
      if (proposta.date) setData(proposta.date)
      if (proposta.time) setHora(proposta.time)
      if (DESTINO_DO_TIPO[proposta.tipo]) setDestino(DESTINO_DO_TIPO[proposta.tipo])
    } catch (err) {
      setErro(
        err.transiente
          ? `${err.message} Dá para decidir na mão normalmente.`
          : `Não deu para pedir ajuda da IA (${err.message}).`
      )
    } finally {
      setEsclarecendo(false)
    }
  }

  const tituloLimpo = titulo.trim()
  const podeArquivar = Boolean(tituloLimpo) && !salvando

  return (
    <div>
      {/* Sem título aqui: a aba do painel já diz "Entrada", e o contador dela
          já diz quantos itens esperam decisão. A posição e o folhear só
          aparecem com mais de um item — com um só, "item 1 de 1" não informa
          nada. Folhear fica em cima, junto da posição: embaixo, misturado
          aos destinos (Algum dia, Lixo...), "Depois" parecia mais um lugar
          para onde o item vai, e caía sozinho numa linha. */}
      {itens.length > 1 && (
        <div className="entrada-navegacao">
          <button
            type="button"
            disabled={salvando}
            onClick={() => setIndice((i) => (i - 1 + itens.length) % itens.length)}
            title="Mostra o item anterior da Entrada, sem decidir nada sobre este ainda."
          >
            ‹ Anterior
          </button>
          <span>
            Item {indice + 1} de {itens.length}
          </span>
          <button
            type="button"
            disabled={salvando}
            onClick={() => setIndice((i) => (i + 1) % itens.length)}
            title="Mostra o próximo item da Entrada, sem decidir nada sobre este ainda."
          >
            Depois ›
          </button>
        </div>
      )}
      <label className="field">
        <span>O que é isso, em uma frase?</span>
        <textarea rows={2} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </label>

      {sugestao && (
        <div className="muted" style={{ fontSize: 'var(--label-sm)', marginBottom: 8 }}>
          A IA achou que isto é {ROTULO_TIPO[sugestao.tipo] || 'algo a decidir'}. Confira antes de arquivar.
        </div>
      )}

      {!IA_DESLIGADA && (
        <button
          type="button"
          onClick={pedirAjuda}
          disabled={esclarecendo || salvando}
          className="entrada-ajuda"
          title="Pede pra IA sugerir contexto, prazo ou tipo — você ainda confirma antes de arquivar."
        >
          {esclarecendo ? 'Pensando...' : '✨ Não sei o que fazer com isso'}
        </button>
      )}

      {/* A regra dos dois minutos vem antes de qualquer arquivamento: se dá
          para resolver agora, organizar aquilo custa mais caro que fazer. */}
      <div className="entrada-dois-minutos">
        <span>Dá para resolver em 2 minutos?</span>
        <button
          type="button"
          onClick={() => executar(() => onConcluir(item))}
          disabled={salvando}
          title="Marca como concluída agora, sem virar próxima ação nem aparecer em nenhuma lista."
        >
          Já fiz
        </button>
      </div>

      <div className="entrada-secao">Se não, isto vira:</div>

      {/* Botão segmentado do MD3: escolher uma entre poucas opções irmãs. */}
      <div className="entrada-destinos" role="group" aria-label="Isto vira">
        {DESTINOS.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={destino === d.id}
            className={destino === d.id ? 'is-escolhido' : ''}
            onClick={() => setDestino(d.id)}
            title={d.dica}
          >
            {/* O ✓ é o do MD3: só a cor de fundo não basta no tema claro,
                onde o contêiner da seleção fica perto da superfície. */}
            {destino === d.id && <span aria-hidden="true">✓ </span>}
            {d.rotulo}
          </button>
        ))}
      </div>

      {destino === 'acao' && (
      <div className="entrada-bloco">
        <div className="entrada-bloco-titulo">Eu que faço — prioridade e contexto</div>
        {/* Prioridade decidida aqui, antes de arquivar: sem isso a tarefa
            nascia sempre em "Média" e só ganhava a prioridade certa numa
            segunda passada pelo editor. */}
        <div className="entrada-contextos">
          {PRIORITIES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`pill ${p.id} entrada-prioridade${priority === p.id ? ' is-escolhido' : ''}`}
              aria-pressed={priority === p.id}
              onClick={() => setPriority(p.id)}
              title={`Prioridade ${p.label} para esta próxima ação.`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="entrada-contextos">
          {contextos.map((c) => (
            <button
              key={c}
              type="button"
              className={`pill-filtro${contexto === c && !novoContexto.trim() ? ' is-escolhido' : ''}`}
              onClick={() => {
                setContexto(contexto === c ? '' : c)
                setNovoContexto('')
              }}
              title={`Marca o contexto @${c} nesta próxima ação.`}
            >
              @{c}
            </button>
          ))}
          <input
            type="text"
            placeholder="novo contexto"
            value={novoContexto}
            onChange={(e) => setNovoContexto(e.target.value)}
            className="entrada-contexto-novo"
            title="Cria um contexto novo, se nenhum dos acima servir."
          />
        </div>
        {/* Um projeto é só a mesma etiqueta repetida em mais de uma tarefa —
            texto livre, não um cadastro à parte. Datalist sugere os que já
            existem sem impedir criar um novo digitando. */}
        <input
          type="text"
          placeholder="parte de um projeto? (opcional)"
          value={projeto}
          onChange={(e) => setProjeto(e.target.value)}
          list="entrada-projetos"
          title="Agrupa esta ação com outras do mesmo projeto (etiqueta livre, ex.: caso-maria)."
        />
        <datalist id="entrada-projetos">
          {projetos.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        {/* Opcional, e só para quem quer: sem estimativa a tarefa continua
            aparecendo na tela Agora, só não entra no filtro por tempo livre. */}
        <input
          type="number"
          min="1"
          placeholder="quanto tempo leva? em minutos (opcional)"
          value={duracao}
          onChange={(e) => setDuracao(e.target.value)}
          title="Ajuda o filtro de tempo livre a sugerir esta ação quando você tiver esse tempo de sobra."
        />
        <button
          type="button"
          className="primary"
          disabled={!podeArquivar}
          onClick={() =>
            executar(() =>
              onProximaAcao(item, {
                titulo: tituloLimpo,
                contexto: contextoFinal || null,
                projeto: projeto.trim() || null,
                duracao: duracao ? Number(duracao) : null,
                priority,
              })
            )
          }
          title="Vira uma ação sua, na lista Próximas — some da Entrada."
        >
          É a próxima ação
        </button>
      </div>
      )}

      {destino === 'aguardando' && (
      <div className="entrada-bloco">
        <div className="entrada-bloco-titulo">Outra pessoa é que faz</div>
        <input
          type="text"
          placeholder="Esperando quem?"
          value={quem}
          onChange={(e) => setQuem(e.target.value)}
          title="Nome de quem precisa responder ou entregar algo antes de você continuar."
        />
        <button
          type="button"
          disabled={!podeArquivar || !quem.trim()}
          onClick={() => executar(() => onAguardando(item, { titulo: tituloLimpo, quem: quem.trim() }))}
          title="Vira um item em Aguardando, com quem e desde quando — some da Entrada."
        >
          Estou esperando
        </button>
      </div>
      )}

      {destino === 'agendar' && (
      <div className="entrada-bloco">
        <div className="entrada-bloco-titulo">Tem dia marcado</div>
        <label className="entrada-dia-inteiro">
          <input type="checkbox" checked={diaInteiro} onChange={(e) => setDiaInteiro(e.target.checked)} />
          Dia inteiro
        </label>
        <div className="field-row">
          <label className="field">
            <span>{diaInteiro ? 'Primeiro dia' : 'Dia'}</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} title="Data do compromisso." />
          </label>
          {diaInteiro ? (
            <label className="field">
              <span>Último dia</span>
              <input type="date" value={dataFim || data} min={data} onChange={(e) => setDataFim(e.target.value)} title="Último dia (inclusive)." />
            </label>
          ) : (
            <label className="field">
              <span>Hora</span>
              <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} title="Hora do compromisso." />
            </label>
          )}
        </div>
        <button
          type="button"
          disabled={!podeArquivar || !data || (!diaInteiro && !hora) || (diaInteiro && dataFim && dataFim < data)}
          onClick={() =>
            executar(() =>
              onAgendar(
                item,
                diaInteiro
                  ? { titulo: tituloLimpo, start: fromInputs(data), end: fromInputs(dataFim || data), allDay: true }
                  : { titulo: tituloLimpo, start: fromInputs(data, hora) }
              )
            )
          }
          title="Vira um evento no Google Calendar, no dia e hora escolhidos — some da Entrada."
        >
          Pôr na agenda
        </button>
      </div>
      )}

      <div className="entrada-secao">Ou ainda:</div>
      <div className="entrada-outros">
        <button
          type="button"
          disabled={!podeArquivar}
          onClick={() => executar(() => onAlgumDia(item, { titulo: tituloLimpo }))}
          title="Guarda para reconsiderar depois, fora das listas ativas — some da Entrada."
        >
          Algum dia
        </button>
        <button
          type="button"
          disabled={!podeArquivar}
          onClick={() => executar(() => onReferencia(item, { titulo: tituloLimpo }))}
          title="Vira uma anotação (sem virar ação) — some da Entrada."
        >
          É só referência
        </button>
        <button
          type="button"
          className="danger"
          disabled={salvando}
          onClick={() => executar(() => onExcluir(item))}
          title="Exclui de vez. Não tem desfazer."
        >
          Lixo
        </button>
      </div>

      {erro && <div className="form-error" style={{ marginTop: 10 }}>{erro}</div>}
    </div>
  )
}

const DESTINOS = [
  { id: 'acao', rotulo: 'Próxima ação', dica: 'Uma ação sua — vai para Próximas.' },
  { id: 'aguardando', rotulo: 'Aguardando', dica: 'Outra pessoa é que faz — vai para Aguardando.' },
  { id: 'agendar', rotulo: 'Agendar', dica: 'Tem dia e hora — vai para o Google Agenda.' },
]

const DESTINO_DO_TIPO = { acao: 'acao', aguardando: 'aguardando', agendar: 'agendar' }

const ROTULO_TIPO = {
  acao: 'uma próxima ação sua',
  aguardando: 'uma espera por outra pessoa',
  agendar: 'algo com hora marcada',
  algum_dia: 'algo para algum dia',
  referencia: 'só referência',
}
