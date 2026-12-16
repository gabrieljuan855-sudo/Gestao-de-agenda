import { eventStart } from './events.js'
import { presenceOf } from './calendarPrefs.js'

// Compromissos que outra pessoa marcou nas suas agendas (a da gestão é o caso
// que motivou isto) e que ainda esperam o seu "vou" ou "não vou". Sem este
// aviso, um compromisso marcado por alguém da gestão só era visto ao abrir o
// dia dele — quando já era tarde para se organizar.

// Até onde se olha para a frente: o bastante para ver com antecedência, sem
// buscar a agenda do ano inteiro a cada atualização.
export const JANELA_DIAS = 45
// "Novo" é o que foi criado há pouco. Sem esse corte, o primeiro uso listaria
// todo compromisso antigo de outra pessoa que nunca teve resposta.
export const NOVO_HA_DIAS = 14

const DIA_MS = 24 * 60 * 60 * 1000

// Quem é "eu": o id da agenda principal é o e-mail da conta. Não dá para usar
// só o `creator.self` do Google, porque ele diz se o criador é a *agenda* em
// que a cópia aparece — numa agenda compartilhada, até o que você mesmo criou
// vem com self falso.
export function meusEmails(agendas = []) {
  return new Set(agendas.filter((c) => c.primary).map((c) => String(c.id).toLowerCase()))
}

export function criadoPorOutraPessoa(event, eu = new Set()) {
  const email = (event.creator?.email || '').toLowerCase()
  if (!email) return false
  if (eu.size === 0) return !event.creator.self
  return !eu.has(email)
}

export function quemCriou(event) {
  return event.creator?.displayName || event.creator?.email || null
}

// Uma chave por cópia do evento: o mesmo id pode existir em duas agendas.
export function chaveDoConvite(event) {
  return `${event.calendarId || 'primary'}|${event.id}`
}

// Aniversário, local de trabalho, "fora do escritório" e o que o Gmail cria
// sozinho não são compromissos marcados por alguém.
function ehCompromissoComum(event) {
  return !event.eventType || event.eventType === 'default'
}

export function convitesParaDecidir(
  events,
  { eu = new Set(), prefs = {}, presence = {}, dispensados = {}, agora = new Date(), novoHaDias = NOVO_HA_DIAS } = {}
) {
  const desde = agora.getTime() - novoHaDias * DIA_MS
  const vistos = new Set()
  const series = new Set()
  const lista = []

  const ordenados = [...events].sort((a, b) => eventStart(a) - eventStart(b))
  for (const event of ordenados) {
    if (event.status === 'cancelled' || !ehCompromissoComum(event)) continue
    const inicio = eventStart(event)
    if (!inicio || inicio < agora) continue
    // Agenda informativa não pede decisão nenhuma.
    if (prefs[event.calendarId]?.occupies === false) continue
    if (!criadoPorOutraPessoa(event, eu)) continue
    const criado = Date.parse(event.created || '')
    if (!Number.isFinite(criado) || criado < desde) continue
    if (presenceOf(event, presence)) continue
    if (dispensados[chaveDoConvite(event)]) continue

    // O mesmo convite aparecendo em duas agendas é um compromisso só.
    const mesmo = `${event.iCalUID || event.id}|${inicio.getTime()}`
    if (vistos.has(mesmo)) continue
    vistos.add(mesmo)

    // De uma série, só a próxima ocorrência: dez linhas iguais da reunião
    // semanal escondiam os compromissos avulsos.
    if (event.recurringEventId) {
      const serie = `${event.calendarId}|${event.recurringEventId}`
      if (series.has(serie)) continue
      series.add(serie)
    }

    lista.push(event)
  }
  return lista
}

// Dos convites, os que ainda não viraram notificação neste aparelho.
export function convitesParaAvisar(lista, avisados = {}) {
  return lista.filter((e) => !avisados[chaveDoConvite(e)])
}

// Os registros (dispensados e avisados) guardam a data em que entraram; o que
// passou disso não volta mais a aparecer, então pode sair do armazenamento.
export function podarRegistro(registro, agora = new Date(), dias = JANELA_DIAS + NOVO_HA_DIAS) {
  const limite = agora.getTime() - dias * DIA_MS
  return Object.fromEntries(Object.entries(registro).filter(([, quando]) => Date.parse(quando) >= limite))
}

export function textoDoConvite(lista) {
  if (lista.length === 0) return null
  const [primeiro] = lista
  const quem = quemCriou(primeiro)
  const quando = eventStart(primeiro).toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    ...(primeiro.start?.dateTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
  if (lista.length === 1) {
    return {
      titulo: `Novo compromisso${quem ? ` de ${quem}` : ''}`,
      corpo: `${primeiro.summary || '(sem título)'} — ${quando}. Vai ou não vai?`,
    }
  }
  return {
    titulo: `${lista.length} compromissos novos marcados por outras pessoas`,
    corpo: `O primeiro: ${primeiro.summary || '(sem título)'} — ${quando}.`,
  }
}

// ---------- o que fica guardado neste aparelho ----------

const CHAVE_DISPENSADOS = 'gestao-agenda:convites-dispensados'
const CHAVE_AVISADOS = 'gestao-agenda:convites-avisados'

function ler(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave)) || null
  } catch {
    return null
  }
}

function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    // Sem armazenamento: vale enquanto a página estiver aberta.
  }
}

export function lerDispensados() {
  return ler(CHAVE_DISPENSADOS) || {}
}

export function dispensarConvite(event, agora = new Date()) {
  const atual = podarRegistro(lerDispensados(), agora)
  const novo = { ...atual, [chaveDoConvite(event)]: agora.toISOString() }
  gravar(CHAVE_DISPENSADOS, novo)
  return novo
}

// null = nunca rodou neste aparelho. A primeira vez só registra o que já
// existe, sem notificar: dezenas de avisos de uma vez ensinariam a ignorá-los.
export function lerAvisados() {
  return ler(CHAVE_AVISADOS)
}

export function registrarAvisados(lista, agora = new Date()) {
  const atual = podarRegistro(lerAvisados() || {}, agora)
  for (const e of lista) atual[chaveDoConvite(e)] = agora.toISOString()
  gravar(CHAVE_AVISADOS, atual)
  return atual
}
