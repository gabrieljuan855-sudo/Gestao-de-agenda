import { semAcento } from './texto.js'

// Criar uma agenda nova pelo app (CREAS, Gestão...), sem ir ao Google Agenda.
// Aqui fica o que não depende da rede: as cores oferecidas e a conferência do
// nome antes de gravar.

// Cores das próprias agendas do Google (as da paleta "calendar"), para a
// agenda nova combinar com as que já existem na tela.
export const CORES_DE_AGENDA = [
  { cor: '#d50000', nome: 'Tomate' },
  { cor: '#f4511e', nome: 'Tangerina' },
  { cor: '#f6bf26', nome: 'Banana' },
  { cor: '#33b679', nome: 'Sálvia' },
  { cor: '#0b8043', nome: 'Manjericão' },
  { cor: '#039be5', nome: 'Pavão' },
  { cor: '#3f51b5', nome: 'Mirtilo' },
  { cor: '#8e24aa', nome: 'Uva' },
  { cor: '#616161', nome: 'Grafite' },
]

export const LIMITE_DO_NOME = 100

// Nome repetido não é proibido pelo Google, mas duas "Gestão" na lista é
// quase sempre um toque duplo ou esquecimento de que ela já existia.
export function erroDoNomeDaAgenda(nome, agendas = []) {
  const limpo = (nome || '').trim()
  if (!limpo) return 'Dê um nome para a agenda.'
  if (limpo.length > LIMITE_DO_NOME) return `O nome pode ter até ${LIMITE_DO_NOME} letras.`
  const igual = agendas.find((a) => semAcento((a.summaryOverride || a.summary || '').trim()) === semAcento(limpo))
  if (igual) return `Já existe a agenda "${igual.summaryOverride || igual.summary}".`
  return null
}
