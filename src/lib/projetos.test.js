import { describe, expect, it } from 'vitest'
import {
  compromissosParaVincular,
  normalizarProjeto,
  normalizarProjetos,
  novoProjeto,
  listarProjetos,
  tarefasDoProjeto,
  eventoDoProjeto,
  PROJETO_PROP,
  tipoDeArquivo,
  normalizarLink,
  nomeSugerido,
  vincularArquivo,
  panoramaDosProjetos,
  fichaParaEtiqueta,
  linhaDoTempoDoProjeto,
  projetosForaDaCobranca,
  pareceIdeia,
  normalizarMarcos,
  adicionarMarco,
  alternarMarco,
  removerMarco,
  proximoMarco,
  historicoDoProjeto,
  juntarConcluidas,
  trechoDaAnotacao,
  arquivoDoDrive,
  tipoDoArquivo,
  juntarArquivos,
  tamanhoLegivel,
  normalizarOndeParei,
  registrarOndeParei,
  LIMITE_ONDE_PAREI,
  precisaDeVoce,
  continuarDeOndeParei,
  proximosPassos,
  diasAte,
  faltaParaOPrazo,
  haQuantoTempo,
} from './projetos.js'

const PROXIMAS = 'l-proximas'
const AGUARDANDO = 'l-aguardando'
const ALGUM_DIA = 'l-algum-dia'
const ENTRADA = 'l-entrada'
const agora = new Date('2026-09-29T12:00:00')

describe('novoProjeto', () => {
  it('usa a etiqueta do nome como id, para as tarefas #etiqueta caírem nele sozinhas', () => {
    const p = novoProjeto('Caso Maria', agora)
    expect(p).toMatchObject({ id: 'caso-maria', nome: 'Caso Maria', situacao: 'ativo', resultado: '', prazo: null })
  })

  it('nome que não vira etiqueta nenhuma não vira projeto', () => {
    expect(novoProjeto('   ', agora)).toBe(null)
    expect(novoProjeto('!!!', agora)).toBe(null)
  })
})

describe('normalizarProjeto', () => {
  it('mantém uma ficha válida', () => {
    const p = { id: 'x', nome: 'X', resultado: 'r', situacao: 'pausado', tipo: 'rotina', prazo: '2026-10-01', createdAt: 'a', updatedAt: 'b', arquivos: [] }
    expect(normalizarProjeto(p, agora)).toEqual(p)
  })

  it('descarta campo estranho e corrige tipo errado', () => {
    const p = normalizarProjeto({ id: 'x', nome: 42, situacao: 'inventada', prazo: 'amanhã', lixo: { a: 1 } }, agora)
    expect(p).toEqual({
      id: 'x',
      nome: 'x',
      resultado: '',
      situacao: 'ativo',
      tipo: 'projeto',
      prazo: null,
      createdAt: agora.toISOString(),
      updatedAt: agora.toISOString(),
      arquivos: [],
    })
  })

  it('sem id não é projeto', () => {
    expect(normalizarProjeto({ nome: 'x' })).toBe(null)
    expect(normalizarProjetos([null, { id: 'a' }, 'x'], agora).map((p) => p.id)).toEqual(['a'])
    expect(normalizarProjetos(undefined)).toEqual([])
  })
})

describe('listarProjetos', () => {
  const registros = [
    { id: 'caso-maria', nome: 'Caso Maria', resultado: '', situacao: 'ativo', prazo: null, updatedAt: '2026-09-01T00:00:00.000Z' },
    { id: 'arquivo', nome: 'Arquivo', resultado: '', situacao: 'concluido', prazo: null, updatedAt: '2026-08-01T00:00:00.000Z' },
  ]

  it('junta fichas e etiquetas soltas, e acha a próxima ação', () => {
    const tasks = [
      { id: 't1', title: 'Ligar', projeto: 'caso-maria', tasklistId: PROXIMAS, status: 'needsAction', priority: 'alta', updated: '2026-09-20T00:00:00.000Z' },
      { id: 't2', title: 'Parecer', projeto: 'caso-maria', tasklistId: AGUARDANDO, status: 'needsAction' },
      { id: 't3', title: 'Solta', projeto: 'caso-joao', tasklistId: AGUARDANDO, status: 'needsAction' },
    ]
    const notes = [{ id: 'n1', projeto: 'caso-maria', updatedAt: '2026-09-25T00:00:00.000Z' }]
    const lista = listarProjetos({ registros, tasks, notes, idProximas: PROXIMAS }, agora)

    expect(lista).toHaveLength(3)
    // Concluído vai para o fim, independente do nome.
    expect(lista[2].id).toBe('arquivo')
    const maria = lista.find((p) => p.id === 'caso-maria')
    expect(maria).toMatchObject({ pendentes: 2, anotacoes: 1, semProximaAcao: false, implicito: false })
    expect(maria.proximaAcao.id).toBe('t1')
    expect(maria.ultimaAtividade).toBe('2026-09-25T00:00:00.000Z')

    const joao = lista.find((p) => p.id === 'caso-joao')
    expect(joao).toMatchObject({ implicito: true, semProximaAcao: true, situacao: 'ativo' })
  })

  it('projeto concluído ou pausado nunca é cobrado por falta de próxima ação', () => {
    const lista = listarProjetos({ registros, tasks: [], notes: [], idProximas: PROXIMAS }, agora)
    expect(lista.find((p) => p.id === 'arquivo').semProximaAcao).toBe(false)
  })

  it('conta as atrasadas', () => {
    const tasks = [
      { id: 't1', projeto: 'caso-maria', tasklistId: PROXIMAS, status: 'needsAction', due: '2026-09-10T00:00:00.000Z' },
    ]
    const lista = listarProjetos({ registros, tasks, notes: [], idProximas: PROXIMAS }, agora)
    expect(lista.find((p) => p.id === 'caso-maria').atrasadas).toBe(1)
  })
})

describe('tarefasDoProjeto', () => {
  it('separa por lista, com as concluídas mais recentes primeiro', () => {
    const tasks = [
      { id: 'a', projeto: 'p', tasklistId: PROXIMAS, status: 'needsAction' },
      { id: 'b', projeto: 'p', tasklistId: AGUARDANDO, status: 'needsAction' },
      { id: 'c', projeto: 'p', tasklistId: ALGUM_DIA, status: 'needsAction' },
      { id: 'd', projeto: 'p', tasklistId: ENTRADA, status: 'needsAction' },
      { id: 'e', projeto: 'p', tasklistId: 'antiga', status: 'needsAction' },
      { id: 'f', projeto: 'p', tasklistId: PROXIMAS, status: 'completed', completed: '2026-09-01T00:00:00.000Z' },
      { id: 'g', projeto: 'p', tasklistId: PROXIMAS, status: 'completed', completed: '2026-09-20T00:00:00.000Z' },
      { id: 'h', projeto: 'outro', tasklistId: PROXIMAS, status: 'needsAction' },
    ]
    const g = tarefasDoProjeto(tasks, 'p', { idProximas: PROXIMAS, idAguardando: AGUARDANDO, idAlgumDia: ALGUM_DIA, idEntrada: ENTRADA })
    expect(g.proximas.map((t) => t.id)).toEqual(['a'])
    expect(g.aguardando.map((t) => t.id)).toEqual(['b'])
    expect(g.algumDia.map((t) => t.id)).toEqual(['c'])
    expect(g.entrada.map((t) => t.id)).toEqual(['d'])
    expect(g.outras.map((t) => t.id)).toEqual(['e'])
    expect(g.concluidas.map((t) => t.id)).toEqual(['g', 'f'])
  })
})

describe('eventoDoProjeto', () => {
  it('reconhece pela marca privada gravada pelo app', () => {
    expect(eventoDoProjeto({ extendedProperties: { private: { [PROJETO_PROP]: 'caso-maria' } } }, 'caso-maria')).toBe(true)
  })

  it('reconhece pela etiqueta escrita no título ou na descrição', () => {
    expect(eventoDoProjeto({ summary: 'Visita #caso-maria' }, 'caso-maria')).toBe(true)
    expect(eventoDoProjeto({ summary: 'Visita', description: 'ver #Caso-Maria' }, 'caso-maria')).toBe(true)
  })

  it('não confunde com etiqueta mais longa nem com outro projeto', () => {
    expect(eventoDoProjeto({ summary: 'Visita #caso-maria-2' }, 'caso-maria')).toBe(false)
    expect(eventoDoProjeto({ summary: 'Visita #caso-joao' }, 'caso-maria')).toBe(false)
    expect(eventoDoProjeto({ summary: 'Visita' }, 'caso-maria')).toBe(false)
  })
})

describe('arquivos vinculados', () => {
  it('reconhece o tipo pelo link', () => {
    expect(tipoDeArquivo('https://docs.google.com/document/d/abc/edit').tipo).toBe('doc')
    expect(tipoDeArquivo('https://docs.google.com/spreadsheets/d/abc').tipo).toBe('planilha')
    expect(tipoDeArquivo('https://drive.google.com/drive/folders/abc').tipo).toBe('pasta')
    expect(tipoDeArquivo('https://drive.google.com/file/d/abc/view').tipo).toBe('drive')
    expect(tipoDeArquivo('https://site.gov.br/edital.pdf').tipo).toBe('pdf')
    expect(tipoDeArquivo('https://site.gov.br/pagina').tipo).toBe('link')
  })

  it('aceita link colado sem protocolo e recusa o que não é http(s)', () => {
    expect(normalizarLink('drive.google.com/file/d/abc')).toBe('https://drive.google.com/file/d/abc')
    expect(normalizarLink('javascript:alert(1)')).toBe(null)
    expect(normalizarLink('texto solto')).toBe(null)
    expect(normalizarLink('')).toBe(null)
  })

  it('sugere um nome quando a pessoa não escreve nenhum', () => {
    expect(nomeSugerido('https://site.gov.br/docs/edital%202026.pdf')).toBe('edital 2026.pdf')
    expect(nomeSugerido('https://docs.google.com/spreadsheets/d/abc')).toBe('Planilha')
    expect(nomeSugerido('https://www.exemplo.com.br/')).toBe('exemplo.com.br')
  })

  it('vincula, não duplica o mesmo link e recusa link inválido', () => {
    const agora = new Date('2026-09-29T12:00:00Z')
    const um = vincularArquivo([], { url: 'drive.google.com/file/d/abc', nome: ' Laudo ' }, agora)
    expect(um).toHaveLength(1)
    expect(um[0]).toMatchObject({ url: 'https://drive.google.com/file/d/abc', nome: 'Laudo', adicionadoEm: agora.toISOString() })
    expect(vincularArquivo(um, { url: 'https://drive.google.com/file/d/abc' }, agora)).toHaveLength(1)
    expect(vincularArquivo(um, { url: 'nada' }, agora)).toBe(null)
  })

  it('a ficha descarta arquivo com link inválido vindo do Drive', () => {
    const p = normalizarProjeto({ id: 'x', arquivos: [{ id: 'a', url: 'javascript:x' }, { id: 'b', url: 'https://a.com/x.pdf' }, 'lixo'] })
    expect(p.arquivos.map((a) => a.id)).toEqual(['b'])
    expect(p.arquivos[0].nome).toBe('x.pdf')
  })
})

describe('rotina', () => {
  it('rotina ativa sem próxima ação não é cobrada como parada', () => {
    const lista = listarProjetos({ registros: [{ id: 'reuniao', nome: 'Reunião', situacao: 'ativo', tipo: 'rotina' }], tasks: [], notes: [], idProximas: 'P' })
    expect(lista[0]).toMatchObject({ tipo: 'rotina', semProximaAcao: false })
  })

  it('fica fora da cobrança da revisão, junto com pausados e concluídos', () => {
    const lista = [
      { id: 'a', tipo: 'projeto', situacao: 'ativo' },
      { id: 'b', tipo: 'rotina', situacao: 'ativo' },
      { id: 'c', tipo: 'projeto', situacao: 'pausado' },
      { id: 'd', tipo: 'projeto', situacao: 'concluido' },
    ]
    expect(projetosForaDaCobranca(lista)).toEqual(['b', 'c', 'd'])
  })
})

describe('panoramaDosProjetos', () => {
  const agora = new Date(2026, 9, 6, 12)
  const lista = [
    { id: 'parado', nome: 'Parado', situacao: 'ativo', tipo: 'projeto', resultado: '', semProximaAcao: true, atrasadas: 0, diasSemAtividade: 30, proximaAcao: null },
    { id: 'andando', nome: 'Andando', situacao: 'ativo', tipo: 'projeto', resultado: 'Pronto', semProximaAcao: false, atrasadas: 1, diasSemAtividade: 20, proximaAcao: { title: 'x'.repeat(90) }, prazo: '2026-10-10' },
    { id: 'reuniao', nome: 'Reunião', situacao: 'ativo', tipo: 'rotina', resultado: '', semProximaAcao: false, atrasadas: 0, diasSemAtividade: 40, proximaAcao: null },
    { id: 'pausado', nome: 'Pausado', situacao: 'pausado', tipo: 'projeto', resultado: '', semProximaAcao: false, atrasadas: 2, diasSemAtividade: 90 },
  ]
  const tasks = [
    { id: 't1', projeto: 'reuniao', title: 'Levar pauta', status: 'needsAction', due: '2026-10-08T00:00:00.000Z' },
    { id: 't2', projeto: 'andando', title: 'Longe', status: 'needsAction', due: '2026-12-01T00:00:00.000Z' },
  ]
  const p = panoramaDosProjetos(lista, tasks, agora)
  const ids = (xs) => xs.map((x) => x.id)

  it('parados, sem resultado e esquecidos só olham projetos ativos (não rotinas)', () => {
    expect(ids(p.parados)).toEqual(['parado'])
    expect(ids(p.semResultado)).toEqual(['parado'])
    expect(ids(p.esquecidos)).toEqual(['andando'])
  })

  it('atrasados e prazos incluem rotina ativa, nunca o pausado', () => {
    expect(ids(p.atrasados)).toEqual(['andando'])
    expect(p.prazos.map((x) => x.titulo)).toEqual(['Levar pauta', 'Prazo do projeto'])
  })

  it('aponta a próxima ação que parece uma ideia inteira', () => {
    expect(ids(p.acaoVaga)).toEqual(['andando'])
    expect(pareceIdeia('Ligar para o cartório')).toBe(false)
  })
})

describe('marcos', () => {
  const base = [
    { id: 'a', titulo: 'Sem data', data: null, feito: false },
    { id: 'b', titulo: 'Relatório', data: '2026-11-30', feito: false },
    { id: 'c', titulo: 'Já feito', data: '2026-09-01', feito: true },
    { id: 'd', titulo: 'Reunião', data: '2026-10-01', feito: false },
  ]

  it('ordena pendentes por data, sem data no fim e feitos por último; descarta lixo', () => {
    expect(normalizarMarcos([...base, null, { id: 'x', titulo: '  ' }, { titulo: 'sem id' }]).map((m) => m.id)).toEqual(['d', 'b', 'a', 'c'])
    expect(normalizarMarcos([{ id: 'z', titulo: 'X', data: 'amanhã', feito: 'sim' }])).toEqual([{ id: 'z', titulo: 'X', data: null, feito: false }])
  })

  it('fica de fora da ficha quando não há nenhum', () => {
    expect(normalizarProjeto({ id: 'p' }, agora).marcos).toBeUndefined()
    expect(normalizarProjeto({ id: 'p', marcos: base }, agora).marcos).toHaveLength(4)
  })

  it('adiciona, alterna e remove', () => {
    const com = adicionarMarco(base, { titulo: '  Novo ', data: '2026-10-15' }, agora)
    expect(com.map((m) => m.titulo)).toContain('Novo')
    expect(adicionarMarco(base, { titulo: '   ' })).toHaveLength(4)
    expect(alternarMarco(base, 'c').find((m) => m.id === 'c').feito).toBe(false)
    expect(removerMarco(base, 'a').map((m) => m.id)).toEqual(['d', 'b', 'c'])
  })

  it('aponta o próximo marco e se ele já venceu', () => {
    expect(proximoMarco(base, '2026-10-06')).toMatchObject({ id: 'd', atrasado: true })
    expect(proximoMarco(base, '2026-09-20')).toMatchObject({ id: 'd', atrasado: false })
    expect(proximoMarco([base[2]], '2026-10-06')).toBeNull()
  })
})

describe('página do projeto', () => {
  const inicio = (e) => new Date(e.start.dateTime)

  it('junta concluídas e compromissos passados, do mais recente ao mais antigo', () => {
    const h = historicoDoProjeto(
      {
        concluidas: [
          { id: 'a', title: 'Ofício enviado', status: 'completed', completed: '2026-10-05T12:00:00Z' },
          { id: 'b', title: 'Sem data', status: 'completed' },
        ],
        eventosPassados: [{ id: 'e', calendarId: 'c', summary: 'Reunião', start: { dateTime: '2026-10-06T13:00:00Z' } }],
      },
      inicio
    )
    expect(h.map((x) => [x.tipo, x.titulo])).toEqual([
      ['compromisso', 'Reunião'],
      ['tarefa', 'Ofício enviado'],
    ])
  })

  it('não repete concluída que veio pelas duas buscas, e ignora pendente', () => {
    const t = { id: 'x', status: 'completed' }
    expect(juntarConcluidas([t, { id: 'p', status: 'needsAction' }], [{ ...t }]).map((x) => x.id)).toEqual(['x'])
  })

  it('resume a anotação numa linha, cortando na palavra', () => {
    expect(trechoDaAnotacao('Visita   feita.\n\nFamília pediu  retorno.')).toBe('Visita feita. Família pediu retorno.')
    expect(trechoDaAnotacao('palavra '.repeat(50), 20)).toBe('palavra palavra…')
    expect(trechoDaAnotacao(undefined)).toBe('')
  })
})

describe('arquivos no Drive do projeto', () => {
  const agora = new Date('2026-10-30T12:00:00Z')

  it('arquivoDoDrive guarda link, id do Drive, formato e tamanho', () => {
    const a = arquivoDoDrive(
      { id: 'abc123', name: 'Relatório.pdf', mimeType: 'application/pdf', webViewLink: 'https://drive.google.com/file/d/abc123/view', size: '2516582' },
      agora
    )
    expect(a).toMatchObject({ url: 'https://drive.google.com/file/d/abc123/view', nome: 'Relatório.pdf', driveId: 'abc123', mime: 'application/pdf', tamanho: 2516582 })
    expect(tipoDoArquivo(a)).toEqual({ tipo: 'pdf', rotulo: 'PDF' })
  })

  it('o tipo vem do formato quando há, e do link quando não', () => {
    expect(tipoDoArquivo({ mime: 'application/vnd.google-apps.spreadsheet', url: 'https://x.com' }).tipo).toBe('planilha')
    expect(tipoDoArquivo({ mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }).rotulo).toBe('Documento do Word')
    expect(tipoDoArquivo({ mime: 'image/jpeg' }).tipo).toBe('imagem')
    expect(tipoDoArquivo({ url: 'https://docs.google.com/document/d/1/edit' }).tipo).toBe('doc')
  })

  it('o registro sobrevive à normalização da ficha, e lixo não passa', () => {
    const ficha = normalizarProjeto({
      id: 'caso',
      arquivos: [{ id: 'a1', url: 'https://drive.google.com/file/d/x/view', nome: 'x', driveId: 'x', mime: 'image/png', tamanho: 10 }, { id: 'a2', url: 'https://ok.com', driveId: 5, tamanho: -1 }],
      pasta: { id: 'pasta1' },
    })
    expect(ficha.arquivos[0]).toMatchObject({ driveId: 'x', mime: 'image/png', tamanho: 10 })
    expect(ficha.arquivos[1]).not.toHaveProperty('driveId')
    expect(ficha.arquivos[1]).not.toHaveProperty('tamanho')
    expect(ficha.pasta).toEqual({ id: 'pasta1', url: 'https://drive.google.com/drive/folders/pasta1' })
    expect(normalizarProjeto({ id: 'c', pasta: { url: 'https://x.com' } })).not.toHaveProperty('pasta')
  })

  it('juntarArquivos não repete o mesmo arquivo do Drive nem o mesmo link', () => {
    const um = arquivoDoDrive({ id: 'd1', name: 'a', webViewLink: 'https://drive.google.com/file/d/d1/view' }, agora)
    const lista = juntarArquivos([um], [um, arquivoDoDrive({ id: 'd2', name: 'b' }, agora)])
    expect(lista.map((a) => a.driveId)).toEqual(['d1', 'd2'])
  })

  it('tamanhoLegivel em português', () => {
    expect(tamanhoLegivel(512)).toBe('512 B')
    expect(tamanhoLegivel(2516582)).toBe('2,4 MB')
    expect(tamanhoLegivel(undefined)).toBe('')
  })
})

describe('coerência da situação', () => {
  const agora = new Date('2026-10-30T12:00:00')
  const tasks = [
    { id: 't1', title: 'Revisar POP', projeto: 'pops', status: 'needsAction', tasklistId: 'prox' },
    { id: 't2', title: 'Feita', projeto: 'feito', status: 'completed', tasklistId: 'prox' },
    { id: 't3', title: 'Ligar', projeto: 'casos', status: 'needsAction', tasklistId: 'prox' },
  ]
  const registros = [
    { id: 'pops', nome: 'POPs', situacao: 'concluido' },
    { id: 'feito', nome: 'Feito', situacao: 'concluido' },
  ]

  it('aponta projeto concluído que ainda tem tarefa pendente', () => {
    const lista = listarProjetos({ registros, tasks, notes: [], idProximas: 'prox' }, agora)
    expect(lista.find((p) => p.id === 'pops').concluidoComPendencias).toBe(true)
    expect(lista.find((p) => p.id === 'feito').concluidoComPendencias).toBe(false)
  })

  it('o panorama mostra concluídos com pendências e etiquetas sem ficha', () => {
    const lista = listarProjetos({ registros, tasks, notes: [], idProximas: 'prox' }, agora)
    const p = panoramaDosProjetos(lista, tasks, agora)
    expect(p.concluidosComPendencias.map((x) => x.id)).toEqual(['pops'])
    expect(p.semFicha.map((x) => x.id)).toEqual(['casos'])
  })

  it('dá uma ficha legível a uma etiqueta solta', () => {
    expect(fichaParaEtiqueta('caso-maria', agora)).toMatchObject({ id: 'caso-maria', nome: 'Caso maria', situacao: 'ativo', tipo: 'projeto' })
    expect(fichaParaEtiqueta('', agora)).toBeNull()
  })
})

describe('linhaDoTempoDoProjeto', () => {
  const inicio = (e) => new Date(e.start.dateTime)
  it('junta tarefa, compromisso, anotação, arquivo e a criação, do mais recente ao mais antigo', () => {
    const itens = linhaDoTempoDoProjeto(
      {
        projeto: { id: 'p', nome: 'P', createdAt: '2026-10-01T10:00:00Z', arquivos: [{ id: 'a1', url: 'https://x.com/a.pdf', nome: 'a.pdf', adicionadoEm: '2026-10-05T10:00:00Z' }] },
        concluidas: [{ id: 't1', title: 'Ligar', status: 'completed', completed: '2026-10-10T10:00:00Z' }],
        eventosPassados: [{ id: 'e1', calendarId: 'c', summary: 'Reunião', start: { dateTime: '2026-10-08T10:00:00Z' } }],
        notas: [
          { id: 'n1', title: 'Ata', createdAt: '2026-10-02T10:00:00Z', updatedAt: '2026-10-09T10:00:00Z' },
          { id: 'n2', title: 'Nova', createdAt: '2026-10-03T10:00:00Z', updatedAt: '2026-10-03T10:00:20Z' },
        ],
      },
      inicio
    )
    expect(itens.map((i) => i.rotulo)).toEqual([
      'Tarefa concluída',
      'Anotação editada',
      'Compromisso',
      'Arquivo adicionado',
      'Anotação criada',
      'Projeto criado',
    ])
  })

  it('projeto só de etiqueta não tem "Projeto criado"', () => {
    expect(linhaDoTempoDoProjeto({ projeto: { id: 'x', nome: 'x', implicito: true, createdAt: '2026-10-01T10:00:00Z' } }, () => null)).toEqual([])
  })
})

describe('onde parei', () => {
  it('guarda o bilhete na ficha, com a data', () => {
    const p = normalizarProjeto({ id: 'p', ondeParei: { texto: '  Liguei para a escola; falta o retorno.  ', em: '2026-12-02T10:00:00.000Z' } }, agora)
    expect(p.ondeParei).toEqual({ texto: 'Liguei para a escola; falta o retorno.', em: '2026-12-02T10:00:00.000Z' })
  })

  it('corta o que passa do limite e descarta formato errado', () => {
    expect(normalizarOndeParei({ texto: 'x'.repeat(LIMITE_ONDE_PAREI + 50) }).texto).toHaveLength(LIMITE_ONDE_PAREI)
    expect(normalizarOndeParei({ texto: 'ok', em: 'ontem' })).toEqual({ texto: 'ok', em: null })
    expect(normalizarOndeParei({ texto: '   ' })).toBeNull()
    expect(normalizarOndeParei('texto solto')).toBeNull()
    expect(normalizarOndeParei({ texto: 42 })).toBeNull()
  })

  it('fica fora da ficha quando não há bilhete, e texto vazio apaga', () => {
    expect(normalizarProjeto({ id: 'p' }, agora).ondeParei).toBeUndefined()
    expect(registrarOndeParei('', agora)).toBeNull()
    expect(normalizarProjeto({ id: 'p', ondeParei: registrarOndeParei('', agora) }, agora).ondeParei).toBeUndefined()
    expect(registrarOndeParei('Parei no relatório', agora)).toEqual({ texto: 'Parei no relatório', em: agora.toISOString() })
  })
})

describe('precisaDeVoce', () => {
  const agora = new Date(2026, 11, 7, 12)
  const base = { situacao: 'ativo', tipo: 'projeto', resultado: 'Pronto', semProximaAcao: false, atrasadas: 0, diasSemAtividade: 1, proximaAcao: { title: 'Ligar' } }
  const lista = [
    { ...base, id: 'mestrado', nome: 'Mestrado', atrasadas: 3, resultado: '', diasSemAtividade: 17, proximaAcao: { title: 'x'.repeat(90) } },
    { ...base, id: 'concurso', nome: 'Concurso', atrasadas: 7, diasSemAtividade: 31 },
    { ...base, id: 'app', nome: 'App', resultado: '', diasSemAtividade: 32, proximaAcao: { title: 'y'.repeat(90) } },
    { ...base, id: 'parado', nome: 'Parado', semProximaAcao: true, proximaAcao: null, diasSemAtividade: 40 },
    { ...base, id: 'em-dia', nome: 'Em dia' },
    { ...base, id: 'reuniao', nome: 'Reunião', tipo: 'rotina', resultado: '', diasSemAtividade: 60, proximaAcao: null },
    { ...base, id: 'pausado', nome: 'Pausado', situacao: 'pausado', atrasadas: 2, resultado: '' },
    { ...base, id: 'fim', nome: 'Fim', situacao: 'concluido', concluidoComPendencias: true, pendentes: 2 },
    { ...base, id: 'solta', nome: 'solta', implicito: true, resultado: '' },
    { ...base, id: 'marco', nome: 'Marco', marcos: [{ id: 'm1', titulo: 'Relatório', data: '2026-12-01', feito: false }] },
  ]
  const r = precisaDeVoce(lista, agora)
  const ids = r.map((x) => x.projeto.id)

  it('cada projeto aparece uma vez só, com todos os motivos juntos', () => {
    expect(new Set(ids).size).toBe(ids.length)
    expect(r.find((x) => x.projeto.id === 'mestrado').motivos.map((m) => m.texto)).toEqual([
      '3 atrasadas',
      'próxima ação vaga',
      'parado há 17 dias',
      'sem resultado definido',
    ])
  })

  it('ordena pelo motivo mais pesado, e entre atrasados pelo número de atrasadas', () => {
    expect(ids).toEqual(['concurso', 'mestrado', 'marco', 'parado', 'fim', 'app', 'solta'])
  })

  it('o que está em dia, a rotina sem atraso e o pausado ficam de fora', () => {
    expect(ids).not.toContain('em-dia')
    expect(ids).not.toContain('reuniao')
    expect(ids).not.toContain('pausado')
  })

  it('etiqueta sem ficha só é cobrada pela ficha, não por resultado', () => {
    expect(r.find((x) => x.projeto.id === 'solta').motivos.map((m) => m.id)).toEqual(['semFicha'])
  })

  it('parado sem próxima ação não é cobrado também como esquecido', () => {
    expect(r.find((x) => x.projeto.id === 'parado').motivos.map((m) => m.id)).toEqual(['semProximaAcao'])
  })
})

describe('panorama com marcos', () => {
  it('marco pendente com data nos próximos 14 dias entra nos prazos', () => {
    const lista = [
      {
        id: 'p',
        nome: 'P',
        situacao: 'ativo',
        tipo: 'projeto',
        marcos: [
          { id: 'a', titulo: 'Diagnóstico entregue', data: '2026-12-10', feito: false },
          { id: 'b', titulo: 'Já feito', data: '2026-12-09', feito: true },
          { id: 'c', titulo: 'Longe', data: '2027-03-01', feito: false },
        ],
      },
    ]
    const p = panoramaDosProjetos(lista, [], new Date(2026, 11, 7, 12))
    expect(p.prazos.map((x) => [x.tipo, x.titulo])).toEqual([['marco', 'Diagnóstico entregue']])
  })
})

describe('continuarDeOndeParei', () => {
  const lista = [
    { id: 'a', nome: 'A', situacao: 'ativo', ultimaAtividade: '2026-12-01T10:00:00Z' },
    { id: 'b', nome: 'B', situacao: 'ativo', ultimaAtividade: '2026-12-06T10:00:00Z' },
    { id: 'c', nome: 'C', situacao: 'ativo', ultimaAtividade: '2026-11-01T10:00:00Z', ondeParei: { texto: 'x', em: '2026-12-07T09:00:00Z' } },
    { id: 'd', nome: 'D', situacao: 'concluido', ultimaAtividade: '2026-12-07T10:00:00Z' },
  ]

  it('primeiro os abertos por último neste aparelho, depois os que mais se mexeram', () => {
    expect(continuarDeOndeParei(lista, ['a']).map((p) => p.id)).toEqual(['a', 'c', 'b'])
  })

  it('sem recentes, vale a atividade (o bilhete conta como atividade)', () => {
    expect(continuarDeOndeParei(lista, []).map((p) => p.id)).toEqual(['c', 'b', 'a'])
  })

  it('concluído e id que não existe mais ficam de fora', () => {
    expect(continuarDeOndeParei(lista, ['d', 'sumiu'], 5).map((p) => p.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('proximosPassos', () => {
  it('um por projeto em andamento com próxima ação, atrasados primeiro', () => {
    const lista = [
      { id: 'a', nome: 'A', situacao: 'ativo', tipo: 'projeto', proximaAcao: { title: 'x' }, atrasadas: 0 },
      { id: 'b', nome: 'B', situacao: 'ativo', tipo: 'projeto', proximaAcao: { title: 'y' }, atrasadas: 2 },
      { id: 'c', nome: 'C', situacao: 'ativo', tipo: 'rotina', proximaAcao: { title: 'z' } },
      { id: 'd', nome: 'D', situacao: 'pausado', tipo: 'projeto', proximaAcao: { title: 'w' } },
      { id: 'e', nome: 'E', situacao: 'ativo', tipo: 'projeto', proximaAcao: null },
    ]
    expect(proximosPassos(lista).map((p) => p.id)).toEqual(['b', 'a'])
  })
})

describe('diasAte', () => {
  it('conta dias de calendário', () => {
    const agora = new Date(2026, 11, 7, 23, 30)
    expect(diasAte('2026-12-08', agora)).toBe(1)
    expect(diasAte('2026-12-07', agora)).toBe(0)
    expect(diasAte('2026-12-01', agora)).toBe(-6)
    expect(diasAte('2027-01-31', agora)).toBe(55)
    expect(diasAte('amanhã', agora)).toBeNull()
  })
})

describe('prazo e tempo ditos em palavras', () => {
  const agora = new Date(2026, 11, 7, 15)
  it('faltaParaOPrazo', () => {
    expect(faltaParaOPrazo('2027-01-31', agora)).toBe('faltam 55 dias')
    expect(faltaParaOPrazo('2026-12-08', agora)).toBe('vence amanhã')
    expect(faltaParaOPrazo('2026-12-07', agora)).toBe('vence hoje')
    expect(faltaParaOPrazo('2026-12-06', agora)).toBe('venceu ontem')
    expect(faltaParaOPrazo('2026-12-04', agora)).toBe('venceu há 3 dias')
    expect(faltaParaOPrazo(null, agora)).toBe('')
  })

  it('haQuantoTempo conta dias de calendário', () => {
    expect(haQuantoTempo(new Date(2026, 11, 7, 1).toISOString(), agora)).toBe('hoje')
    expect(haQuantoTempo(new Date(2026, 11, 6, 23).toISOString(), agora)).toBe('ontem')
    expect(haQuantoTempo(new Date(2026, 10, 6, 12).toISOString(), agora)).toBe('há 31 dias')
    expect(haQuantoTempo('quebrado', agora)).toBe('')
  })
})

describe('compromissosParaVincular', () => {
  const agora = new Date('2026-12-16T10:00:00-03:00')
  const ev = (id, summary, extra = {}) => ({
    id,
    summary,
    calendarSummary: 'Gestão',
    start: { dateTime: '2026-12-20T14:00:00-03:00' },
    end: { dateTime: '2026-12-20T15:00:00-03:00' },
    ...extra,
  })

  it('traz os próximos, fora os que já são do projeto, os passados e os registros do app', () => {
    const lista = [
      ev('a', 'Reunião de rede'),
      ev('b', 'Já é do caso', { extendedProperties: { private: { [PROJETO_PROP]: 'caso' } } }),
      ev('c', 'Audiência #caso'),
      ev('d', 'Passou', { start: { dateTime: '2026-12-01T14:00:00-03:00' } }),
      ev('e', 'Foco', { extendedProperties: { private: { gestaoAgendaTarefaId: 't1' } } }),
      ev('f', 'Cancelado', { status: 'cancelled' }),
    ]
    expect(compromissosParaVincular(lista, 'caso', '', agora).map((e) => e.id)).toEqual(['a'])
  })

  it('filtra por palavra no título ou na agenda, sem acento', () => {
    const lista = [ev('a', 'Reunião de rede'), ev('b', 'Visita', { calendarSummary: 'Pessoal' })]
    expect(compromissosParaVincular(lista, 'caso', 'reuniao gestao', agora).map((e) => e.id)).toEqual(['a'])
    expect(compromissosParaVincular(lista, 'caso', 'pessoal', agora).map((e) => e.id)).toEqual(['b'])
  })
})
