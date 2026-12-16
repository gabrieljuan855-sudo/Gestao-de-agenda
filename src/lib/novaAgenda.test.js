import { describe, it, expect, vi } from 'vitest'
import { erroDoNomeDaAgenda } from './novaAgenda.js'
import { criarApiDaAgenda } from './googleAgenda.js'

describe('erroDoNomeDaAgenda', () => {
  const agendas = [{ summary: 'Gestão' }, { summary: 'x', summaryOverride: 'Família' }]

  it('aceita nome novo', () => {
    expect(erroDoNomeDaAgenda('  CREAS ', agendas)).toBeNull()
  })

  it('recusa vazio, longo demais e repetido (sem olhar acento nem caixa)', () => {
    expect(erroDoNomeDaAgenda('   ', agendas)).toMatch(/nome/)
    expect(erroDoNomeDaAgenda('a'.repeat(101), agendas)).toMatch(/até 100/)
    expect(erroDoNomeDaAgenda('gestao', agendas)).toBe('Já existe a agenda "Gestão".')
    expect(erroDoNomeDaAgenda('FAMÍLIA', agendas)).toMatch(/Família/)
  })
})

describe('createCalendar', () => {
  it('cria a agenda e aplica a cor na lista', async () => {
    const request = vi.fn(async (url, opcoes) => {
      if (url.endsWith('/calendars')) return { id: 'nova@group', summary: JSON.parse(opcoes.body).summary }
      return { id: 'nova@group', summary: 'CREAS', backgroundColor: JSON.parse(opcoes.body).backgroundColor }
    })
    const r = await criarApiDaAgenda(request).createCalendar({ nome: 'CREAS', cor: '#039be5', fuso: 'America/Sao_Paulo' })
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ summary: 'CREAS', timeZone: 'America/Sao_Paulo' })
    expect(request.mock.calls[1][0]).toMatch(/calendarList\/nova%40group\?colorRgbFormat=true$/)
    expect(r.backgroundColor).toBe('#039be5')
  })

  it('se só a cor falhar, devolve a agenda criada em vez de erro', async () => {
    const request = vi.fn(async (url) => {
      if (url.endsWith('/calendars')) return { id: 'nova@group', summary: 'CREAS' }
      throw new Error('falhou')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await criarApiDaAgenda(request).createCalendar({ nome: 'CREAS', cor: '#039be5' })
    expect(r.id).toBe('nova@group')
  })
})
