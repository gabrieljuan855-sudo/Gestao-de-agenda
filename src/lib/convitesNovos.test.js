import { describe, it, expect } from 'vitest'
import {
  meusEmails,
  criadoPorOutraPessoa,
  convitesParaDecidir,
  convitesParaAvisar,
  podarRegistro,
  chaveDoConvite,
  textoDoConvite,
} from './convitesNovos.js'
import { PRESENCE_PROP } from './calendarPrefs.js'

const agora = new Date('2026-12-16T10:00:00-03:00')
const eu = meusEmails([{ id: 'Eu@gmail.com', primary: true }, { id: 'gestao@group.calendar.google.com' }])

function evento(extra = {}) {
  return {
    id: 'e1',
    calendarId: 'gestao@group.calendar.google.com',
    summary: 'Reunião da gestão',
    created: '2026-12-15T12:00:00Z',
    creator: { email: 'chefe@prefeitura.gov.br', displayName: 'Chefe' },
    start: { dateTime: '2026-12-20T14:00:00-03:00' },
    end: { dateTime: '2026-12-20T15:00:00-03:00' },
    ...extra,
  }
}

describe('criadoPorOutraPessoa', () => {
  it('reconhece o que eu mesmo criei numa agenda compartilhada, mesmo com self falso', () => {
    expect(criadoPorOutraPessoa(evento({ creator: { email: 'eu@gmail.com', self: false } }), eu)).toBe(false)
  })

  it('o que outra pessoa criou conta', () => {
    expect(criadoPorOutraPessoa(evento(), eu)).toBe(true)
  })

  it('sem saber quem sou, cai no self do Google', () => {
    expect(criadoPorOutraPessoa(evento({ creator: { email: 'x@y.com', self: true } }))).toBe(false)
    expect(criadoPorOutraPessoa(evento())).toBe(true)
  })
})

describe('convitesParaDecidir', () => {
  const base = { eu, agora }

  it('lista o compromisso novo de outra pessoa sem resposta', () => {
    expect(convitesParaDecidir([evento()], base)).toHaveLength(1)
  })

  it('fica de fora o que já tem resposta: RSVP, marca no evento ou escolha local', () => {
    const rsvp = evento({ attendees: [{ email: 'eu@gmail.com', self: true, responseStatus: 'accepted' }] })
    const marca = evento({ extendedProperties: { private: { [PRESENCE_PROP]: 'nao' } } })
    expect(convitesParaDecidir([rsvp, marca], base)).toEqual([])
    expect(convitesParaDecidir([evento()], { ...base, presence: { e1: 'vou' } })).toEqual([])
  })

  it('fica de fora o que passou, o antigo, o cancelado e o da agenda informativa', () => {
    expect(convitesParaDecidir([evento({ start: { dateTime: '2026-12-10T14:00:00-03:00' } })], base)).toEqual([])
    expect(convitesParaDecidir([evento({ created: '2026-10-01T12:00:00Z' })], base)).toEqual([])
    expect(convitesParaDecidir([evento({ status: 'cancelled' })], base)).toEqual([])
    const prefs = { 'gestao@group.calendar.google.com': { occupies: false } }
    expect(convitesParaDecidir([evento()], { ...base, prefs })).toEqual([])
  })

  it('fica de fora o dispensado e o que não é compromisso comum', () => {
    const dispensados = { [chaveDoConvite(evento())]: agora.toISOString() }
    expect(convitesParaDecidir([evento()], { ...base, dispensados })).toEqual([])
    expect(convitesParaDecidir([evento({ eventType: 'birthday' })], base)).toEqual([])
  })

  it('de uma série, só a próxima ocorrência; o mesmo convite em duas agendas, uma vez', () => {
    const serie = [
      evento({ id: 's_2', recurringEventId: 's', start: { dateTime: '2026-12-27T14:00:00-03:00' } }),
      evento({ id: 's_1', recurringEventId: 's' }),
    ]
    const r = convitesParaDecidir(serie, base)
    expect(r.map((e) => e.id)).toEqual(['s_1'])

    const duas = [evento({ iCalUID: 'u' }), evento({ iCalUID: 'u', calendarId: 'eu@gmail.com', id: 'e1b' })]
    expect(convitesParaDecidir(duas, base)).toHaveLength(1)
  })
})

describe('avisos', () => {
  it('só avisa do que ainda não foi avisado', () => {
    const a = evento()
    const b = evento({ id: 'e2' })
    expect(convitesParaAvisar([a, b], { [chaveDoConvite(a)]: agora.toISOString() })).toEqual([b])
  })

  it('poda o registro antigo', () => {
    const r = podarRegistro({ velho: '2026-01-01T00:00:00Z', novo: '2026-12-15T00:00:00Z' }, agora)
    expect(Object.keys(r)).toEqual(['novo'])
  })

  it('monta o texto de um e de vários', () => {
    expect(textoDoConvite([evento()]).titulo).toBe('Novo compromisso de Chefe')
    expect(textoDoConvite([evento(), evento({ id: 'e2' })]).titulo).toMatch(/^2 compromissos novos/)
    expect(textoDoConvite([])).toBeNull()
  })
})
