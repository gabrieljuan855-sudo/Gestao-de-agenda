import { dateOnlyFromISO, toDateInput } from '../../lib/dates.js'
import { eventStart, isAllDay } from '../../lib/events.js'

// Como as datas e os nomes aparecem nas telas de Projetos — um lugar só, para
// a lista, o Início e a página do projeto falarem do mesmo jeito.

export function dataCurta(valor) {
  return dateOnlyFromISO(valor).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export function quandoDoEvento(event) {
  const inicio = eventStart(event)
  const dia = inicio.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
  if (isAllDay(event)) return dia
  return `${dia} · ${inicio.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

export function hojeIso() {
  return toDateInput(new Date())
}

// Dentro do projeto a etiqueta "#caso-maria" no título só repete o óbvio.
export function semEtiqueta(titulo, projetoId) {
  const escapado = projetoId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return (titulo || '').replace(new RegExp(`\\s*#${escapado}(?![\\w-])`, 'gi'), '').trim() || titulo || '(sem título)'
}

export function tituloDaNota(n) {
  return n.title?.trim() || n.body?.trim().split('\n')[0] || '(sem título)'
}
