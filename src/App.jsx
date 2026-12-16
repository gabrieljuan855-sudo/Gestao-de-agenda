import { useEffect, useState, useCallback, useRef } from 'react'
import { initGoogleAuth, signIn, signOut, retryAuth } from './lib/googleAuth.js'
import {
  listAllEvents,
  listCompletedTasks,
  createEvent,
  deleteEvent,
  setEventPresence,
  listAllTasks,
  listCalendars,
  listTaskLists,
  createTask,
  completeTask,
  updateTask,
  reopenTask,
  deleteTask,
  prefetchFocusEvents,
  garantirLista,
  moverTarefa,
  salvarEvento,
  excluirEvento,
  carregarSerie,
  pastaDoProjeto,
  updateEvent,
  createCalendar,
} from './lib/googleApi.js'
import {
  LISTA_ENTRADA,
  LISTA_PROXIMAS,
  LISTA_AGUARDANDO,
  LISTA_ALGUM_DIA,
  LISTAS_GTD,
  acharLista,
} from './lib/gtd.js'
import { enfileirar, descarregar, quantasPendentes } from './lib/outbox.js'
import { lerCacheDeAgenda, gravarCacheDeAgenda } from './lib/agendaCache.js'
import { isOverdueTask } from './lib/tasks.js'
import { parseQuickAdd, decidirDestino } from './lib/nlp.js'
import { construirRecorrencia } from './lib/recorrencia.js'
import { rangeForView, shiftReference, isSameDay, toDateInput, fromInputs } from './lib/dates.js'
import { findDefaultCalendar, acharAgendaNoTexto } from './lib/defaults.js'
import { tarefaDoEvento, eventoDaTarefa } from './lib/conversao.js'
import QuickAdd from './components/QuickAdd.jsx'
import Logo from './components/Logo.jsx'
import Rail from './components/Rail.jsx'
import FocusOverlay from './components/FocusOverlay.jsx'
import useFocusTimer from './lib/useFocusTimer.js'
import Backlog from './components/Backlog.jsx'
import Notes from './components/Notes.jsx'
import useNotes from './lib/useNotes.js'
import Entrada from './components/Entrada.jsx'
import Aguardando from './components/Aguardando.jsx'
import ProjetosPainel from './components/ProjetosPainel.jsx'
import useProjetos from './lib/useProjetos.js'
import useNovaVersao from './lib/useNovaVersao.js'
import useGuardaRoupa from './lib/useGuardaRoupa.js'
import { lookDoDia, dataLocalDe } from './lib/guardaRoupa.js'
import GuardaRoupa from './components/GuardaRoupa.jsx'
import RoupaDoDia from './components/RoupaDoDia.jsx'
import { roupaDoDiaVisivel, msAteOLimite, lerDispensada, gravarDispensada } from './lib/roupaDoDiaNaTela.js'
import { listarProjetos, projetosForaDaCobranca, proximosPassos } from './lib/projetos.js'
import { gravarRecente } from './lib/projetosRecentes.js'
import Trabalho from './components/Trabalho.jsx'
import HorarioTrabalho from './components/HorarioTrabalho.jsx'
import { loadWorkSchedule } from './lib/schedule.js'
import ShortcutsOverlay from './components/ShortcutsOverlay.jsx'
import useAtalhos from './lib/useAtalhos.js'
import { montarEventoDeConclusao } from './lib/taskDoneEvent.js'
import useRevisao from './lib/useRevisao.js'
import Revisao from './components/Revisao.jsx'
import RevisaoGuiada from './components/RevisaoGuiada.jsx'
import { lerUltimaRevisao, gravarUltimaRevisao, textoDaRevisao, revisaoAtrasada } from './lib/revisaoRegistro.js'
import SearchPanel from './components/SearchPanel.jsx'
import PeriodBar from './components/PeriodBar.jsx'
import DayView from './components/DayView.jsx'
import WeekView from './components/WeekView.jsx'
import MonthView from './components/MonthView.jsx'
import ListaView from './components/ListaView.jsx'
import SeletorDeAgenda from './components/SeletorDeAgenda.jsx'
import { filtrarPorAgenda } from './lib/listaAgenda.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import EventEditor from './components/EventEditor.jsx'
import TaskEditor from './components/TaskEditor.jsx'
import CalendarSettings from './components/CalendarSettings.jsx'
import Banner from './components/Banner.jsx'
import ConfirmDialog from './components/ConfirmDialog.jsx'
import {
  loadCalendarPrefs,
  saveCalendarPrefs,
  loadPresence,
  setPresence,
  presenceOf,
  occupiesTime,
  isInformational,
  needsPresence,
  isDeclined,
  avisaDoEvento,
} from './lib/calendarPrefs.js'
import { lerConfigDeAvisos, gravarConfigDeAvisos } from './lib/lembretes.js'
import useLembretes from './lib/useLembretes.js'
import useConvitesNovos from './lib/useConvitesNovos.js'
import { lerDispensados, dispensarConvite } from './lib/convitesNovos.js'
import ConvitesNovos from './components/ConvitesNovos.jsx'

// O Worker devolve o motivo de um login que falhou em /?erro_login=<codigo>
// (ver worker/auth.js). Sem traduzir isso para a tela, o usuário só via a tela
// de login de novo, sem nenhuma pista do que houve.
const MOTIVO_LOGIN = {
  pedido_incompleto: 'O Google não devolveu os dados do login. Tente de novo.',
  estado_invalido:
    'O cookie do login não voltou — costuma ser bloqueio de cookies no navegador, ou a tentativa ter demorado mais de 10 minutos. Tente de novo.',
  sem_refresh_token:
    'O Google não enviou a credencial de longa duração. Remova o acesso deste app em myaccount.google.com/permissions e entre de novo.',
  conta_nao_autorizada: 'Essa conta do Google não é a autorizada neste app.',
  access_denied: 'A permissão foi recusada na tela do Google.',
  redirect_uri_mismatch:
    'O endereço de retorno não confere com o cadastrado no Google Cloud (URIs de redirecionamento autorizados).',
}

// Lê e limpa o motivo da URL: deixá-lo ali faria o aviso reaparecer a cada
// recarregamento, muito depois de ter deixado de valer.
function motivoDoLogin() {
  const params = new URLSearchParams(window.location.search)
  const codigo = params.get('erro_login')
  if (!codigo) return null
  window.history.replaceState({}, '', window.location.pathname)
  return { codigo, texto: MOTIVO_LOGIN[codigo] || codigo }
}

// Onde a pessoa está no app mora no endereço (?tela=projetos&projeto=id):
// o voltar do navegador volta de verdade, e um link abre direto no projeto.
// Projetos era uma janela por cima da agenda — fechava no clique fora e não
// tinha endereço —, e por isso nunca chegou a ser um lugar.
function lerLugarDaUrl() {
  const params = new URLSearchParams(window.location.search)
  const tela = params.get('tela') === 'projetos' ? 'projetos' : 'agenda'
  return { tela, projeto: tela === 'projetos' ? params.get('projeto') || null : null }
}

function urlDoLugar({ tela, projeto }) {
  if (tela !== 'projetos') return window.location.pathname
  const params = new URLSearchParams({ tela })
  if (projeto) params.set('projeto', projeto)
  return `${window.location.pathname}?${params}`
}

// "Bom dia" em vez do nome do app no topo: quem abre isso é uma pessoa só, e
// ela já sabe onde está.
function greeting(date = new Date()) {
  const h = date.getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

export default function App() {
  // Booleano, e não o token: o token gira sozinho a cada renovação, e a tela
  // não tem nada a ver com o valor dele. Guardar a string aqui fazia cada
  // renovação disparar um recarregamento inteiro da agenda.
  const [signedIn, setSignedIn] = useState(false)
  const [view, setView] = useState('day')
  // Nasce do que sobrou da última sessão, não vazio: sem isso, abrir o app
  // sem rede (ou antes de listAllEvents/listAllTasks responderem) mostrava
  // uma agenda em branco indistinguível de "não tem nada marcado".
  const [events, setEvents] = useState(() => lerCacheDeAgenda().events)
  const [tasks, setTasks] = useState(() => lerCacheDeAgenda().tasks)
  const [activeTask, setActiveTask] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showCompleted, setShowCompleted] = useState(false)
  const [reference, setReference] = useState(() => new Date())
  const [editingEvent, setEditingEvent] = useState(null)
  const [editingTask, setEditingTask] = useState(null)
  const [calendars, setCalendars] = useState(() => lerCacheDeAgenda().calendars)
  // Todas as agendas que aparecem na tela (inclusive as só de leitura) — é
  // o que o filtro por agenda oferece. `calendars` é só onde dá para gravar.
  const [agendasVisiveis, setAgendasVisiveis] = useState([])
  // Qual agenda a tela está mostrando (null = todas). Não fica salvo de uma
  // sessão para a outra de propósito: um filtro esquecido faria o dia
  // parecer vazio sem motivo à vista.
  const [agendaFiltro, setAgendaFiltro] = useState(null)
  const [taskLists, setTaskLists] = useState([])
  // Onde a captura cai. Vazio só até a primeira carga terminar.
  const [entradaId, setEntradaId] = useState('')
  const [capturasPendentes, setCapturasPendentes] = useState(0)
  const [calendarPrefs, setCalendarPrefs] = useState({})
  const [presence, setPresenceState] = useState(() => loadPresence())
  const [showCalendarSettings, setShowCalendarSettings] = useState(false)
  const [configDeAvisos, setConfigDeAvisos] = useState(lerConfigDeAvisos)
  const [authStatus, setAuthStatus] = useState('loading')
  const [loadError, setLoadError] = useState(null)
  const [loginError] = useState(motivoDoLogin)
  const [presenceError, setPresenceError] = useState(null)
  const [registroError, setRegistroError] = useState(null)
  const [agendaError, setAgendaError] = useState(null)
  // O horário de trabalho decide o que a tela Agora conta como "tempo livre"
  // e o que o Dia mostra como vão livre — mora aqui, e não dentro de Agora,
  // porque o DayView também precisa dele.
  const [workSchedule, setWorkSchedule] = useState(() => loadWorkSchedule())

  useEffect(() => {
    initGoogleAuth(setSignedIn, setAuthStatus)
  }, [])

  // As agendas e listas mudam raramente: basta buscar uma vez por sessão,
  // para alimentar os seletores de onde gravar.
  //
  // A Entrada é garantida aqui: ela precisa existir antes da primeira
  // captura, e criá-la sozinha evita que o app dependa de o usuário ter
  // montado a lista à mão no Google Tasks (que é o que acontece hoje com as
  // listas "Prioridade ...", e falha em silêncio quando não existem).
  useEffect(() => {
    if (!signedIn) return
    Promise.all([listCalendars(), listTaskLists()])
      .then(async ([cals, lists]) => {
        const writable = cals.filter((c) => c.accessRole === 'owner' || c.accessRole === 'writer')
        setCalendars(writable)
        setAgendasVisiveis(cals)
        gravarCacheDeAgenda({ calendars: writable })
        setCalendarPrefs(loadCalendarPrefs(cals))
        try {
          // Em sequência, não em paralelo: criar quatro listas de uma vez é
          // justamente o tipo de rajada que a API do Tasks recusa.
          let atuais = lists
          for (const titulo of LISTAS_GTD) {
            const lista = await garantirLista(atuais, titulo)
            if (!atuais.some((l) => l.id === lista.id)) atuais = [...atuais, lista]
          }
          setTaskLists(atuais)
          setEntradaId(acharLista(atuais, LISTA_ENTRADA)?.id || '')
        } catch (err) {
          // Sem as listas a captura ainda funciona: cai na lista padrão do
          // Google. Melhor guardar no lugar errado do que perder o que a
          // pessoa acabou de tirar da cabeça.
          console.error('Não deu para garantir as listas do método:', err)
          setTaskLists(lists)
          setEntradaId(acharLista(lists, LISTA_ENTRADA)?.id || '')
        }
      })
      .catch((err) => console.error('Não deu para carregar agendas e listas:', err))
  }, [signedIn])

  const reload = useCallback(async () => {
    if (!signedIn) return
    setLoading(true)
    setLoadError(null)
    try {
      const { timeMin, timeMax } = rangeForView(view, reference)
      const [evts, tks] = await Promise.all([
        listAllEvents({ timeMin, timeMax }),
        listAllTasks({ showCompleted }),
      ])
      setEvents(evts)
      setTasks(tks)
      gravarCacheDeAgenda({ events: evts, tasks: tks })
    } catch (err) {
      // Engolir o erro deixava a tela com a agenda vazia, como se o dia não
      // tivesse nada marcado — indistinguível de estar tudo certo.
      console.error(err)
      setLoadError(err.message)
    } finally {
      setLoading(false)
    }
  }, [signedIn, showCompleted, view, reference])

  useEffect(() => {
    reload()
  }, [reload])

  // O contador de pomodoro por tarefa (Backlog) não pode depender só dos
  // eventos da view aberta na tela — quem está vendo o mês de setembro não
  // pode achar que uma tarefa nunca teve foco só porque os blocos dela ficaram
  // em agosto. Busca à parte, num período bem mais largo, atualizada quando
  // loga e ao fim de cada ciclo de foco (que é quando um bloco novo é gravado).
  const [focusEvents, setFocusEvents] = useState([])

  const reloadFocusEvents = useCallback(() => {
    if (!signedIn) return
    prefetchFocusEvents()
      .then(setFocusEvents)
      .catch((err) => console.error('Não foi possível carregar o histórico de blocos de foco:', err))
  }, [signedIn])

  useEffect(() => {
    reloadFocusEvents()
  }, [reloadFocusEvents])

  // O app nunca se atualizava sozinho: deixado aberto no bolso a tarde
  // inteira, um compromisso criado no computador só aparecia depois de uma
  // navegação manual — e a própria virada do dia passava batido, com a tela
  // de "hoje" presa na data em que foi aberta. Agora ele confere isso sempre
  // que volta a ficar visível (trocar de app e voltar, destravar o celular)
  // e, para quem deixa a tela ligada a noite toda sem minimizar nada, também
  // a cada alguns minutos.
  useEffect(() => {
    let lastToday = new Date()

    function checkAndReload() {
      if (document.visibilityState !== 'visible') return
      const now = new Date()
      // A referência só é empurrada se ainda apontava para o "hoje" de antes
      // da virada: navegar de propósito para outro dia não pode ser desfeito
      // só porque a meia-noite passou enquanto o app ficava aberto.
      setReference((r) => (isSameDay(r, lastToday) && !isSameDay(r, now) ? now : r))
      lastToday = now
      reload()
    }

    document.addEventListener('visibilitychange', checkAndReload)
    window.addEventListener('focus', checkAndReload)
    const id = setInterval(checkAndReload, 5 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', checkAndReload)
      window.removeEventListener('focus', checkAndReload)
      clearInterval(id)
    }
  }, [reload])

  async function handleCreateEvent(preview) {
    // O criado volta para quem chamou: o atalho rápido do Criar precisa do
    // id para poder desfazer sem recarregar a página inteira.
    const criado = await createEvent({
      title: preview.title,
      start: preview.start,
      end: preview.end,
      calendarId: preview.calendarId || 'primary',
      recurrence: preview.recurrence,
      allDay: preview.allDay,
      // A marca do projeto, quando o compromisso nasce dentro de um.
      extendedProperties: preview.extendedProperties,
    })
    await reload()
    return criado
  }

  async function handleCreateTask(preview) {
    const criada = await createTask({
      title: preview.title,
      priority: preview.priority,
      due: preview.due,
      contexto: preview.contexto,
      projeto: preview.projeto,
      tasklistId: preview.tasklistId || '@default',
    })
    await reload()
    return criada
  }

  // O Criar acerta sozinho quando o texto já tem sinal explícito (hora certa
  // = compromisso; prazo/prioridade/@contexto/#projeto = próxima ação) — ver
  // decidirDestino em nlp.js. Desfazer existe porque um parser que acerta
  // sozinho também erra sozinho de vez em quando.
  async function handleDesfazerEventoRapido({ id, calendarId }) {
    await deleteEvent({ id, calendarId })
    await reload()
  }

  async function handleDesfazerTarefaRapida({ id, tasklistId }) {
    await deleteTask({ id, tasklistId })
    await reload()
  }

  const gravarCaptura = useCallback(
    (texto, due = null) =>
      createTask({ title: texto, due, tasklistId: entradaId || '@default' }),
    [entradaId]
  )

  // Capturar não pode falhar: é o gesto que sustenta a confiança no sistema
  // inteiro. Se a rede não estiver lá (rua, elevador, prédio antigo), o texto
  // fica na fila local e sobe depois — a tela pode dizer "guardado" sem
  // mentir, porque está mesmo.
  const handleCapture = useCallback(
    async ({ texto, due }) => {
      try {
        await gravarCaptura(texto, due)
        await reload()
      } catch (err) {
        console.error('Captura foi para a fila local:', err)
        enfileirar(texto, due)
        setCapturasPendentes(quantasPendentes())
      }
    },
    [gravarCaptura, reload]
  )

  // A fila tenta esvaziar quando o app volta a ficar visível ou a rede
  // reaparece — os dois momentos em que ela tem chance real de subir.
  const descarregarFila = useCallback(async () => {
    if (!signedIn || quantasPendentes() === 0) return
    const { enviados, restantes } = await descarregar((texto, due) => gravarCaptura(texto, due))
    setCapturasPendentes(restantes)
    if (enviados > 0) await reload()
  }, [signedIn, gravarCaptura, reload])

  useEffect(() => {
    setCapturasPendentes(quantasPendentes())
    if (!signedIn) return
    descarregarFila()
    window.addEventListener('online', descarregarFila)
    document.addEventListener('visibilitychange', descarregarFila)
    return () => {
      window.removeEventListener('online', descarregarFila)
      document.removeEventListener('visibilitychange', descarregarFila)
    }
  }, [signedIn, descarregarFila])

  // Captura por URL: abrir /?capturar=texto guarda na Entrada e pronto.
  //
  // É o que destrava a captura de verdade no iPhone, onde PWA não tem
  // compartilhamento do sistema: dá para montar um Atalho ("Ei Siri, anotar")
  // ou um toque nas costas do aparelho que abre esse endereço. Sem isso, a
  // captura fora da mesa dependia de abrir o app, esperar carregar e achar o
  // campo — tempo suficiente para a pessoa desistir e deixar na cabeça.
  const [capturaDaUrl, setCapturaDaUrl] = useState(null)

  useEffect(() => {
    const texto = new URLSearchParams(window.location.search).get('capturar')
    if (!texto || !texto.trim() || !signedIn || !entradaId) return
    // Limpa a URL antes de gravar: se a pessoa recarregar a página depois,
    // não pode capturar a mesma coisa de novo.
    window.history.replaceState({}, '', window.location.pathname)
    const textoLimpo = texto.trim()
    // Mesmo entendimento do Criar: "atualizar PLANCOM amanhã" vira prazo, e
    // um compromisso ("reunião sexta 14h", "22/10 dia inteiro", "férias 20 a
    // 31/10") vai direto para a agenda. Antes a captura por link sempre
    // virava tarefa na Entrada, até quando o texto dizia com todas as letras
    // que era um compromisso. Se a agenda falhar (sem rede), cai na Entrada
    // como sempre — capturar não pode perder nada.
    const preview = parseQuickAdd(textoLimpo)
    const gravar =
      decidirDestino(preview) === 'evento'
        ? handleCreateEvent({
            title: preview.title,
            start: preview.start,
            end: preview.end,
            allDay: preview.allDay,
            calendarId: (acharAgendaNoTexto(textoLimpo, calendars) || findDefaultCalendar(calendars) || calendars[0])?.id,
            recurrence: preview.recorrencia ? construirRecorrencia(preview.recorrencia, preview.start) : undefined,
          }).catch(() => handleCapture({ texto: textoLimpo, due: null }))
        : handleCapture({ texto: textoLimpo, due: preview.type === 'task' ? preview.due : null })
    gravar.then(() => setCapturaDaUrl(textoLimpo)).catch(() => setCapturaDaUrl(textoLimpo))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, entradaId, handleCapture])

  function openDay(day) {
    setReference(day)
    setView('day')
  }

  const focus = useFocusTimer({
    activeTask,
    onCycleComplete: () => {
      reload()
      reloadFocusEvents()
    },
  })
  const notesState = useNotes({ signedIn })
  const projetosState = useProjetos({ signedIn })
  const guardaRoupa = useGuardaRoupa({ signedIn })
  // A roupa do dia só aparece antes das 8h (ver roupaDoDiaNaTela.js). O
  // relógio é guardado em estado para o cartão sumir sozinho às 8h, com a
  // tela aberta, e o dia "dispensado" para o × valer até amanhã.
  const [agoraDaRoupa, setAgoraDaRoupa] = useState(() => new Date())
  const [roupaDispensadaEm, setRoupaDispensadaEm] = useState(lerDispensada)
  useEffect(() => {
    const falta = msAteOLimite(agoraDaRoupa)
    if (!falta) return undefined
    const t = setTimeout(() => setAgoraDaRoupa(new Date()), falta + 1000)
    return () => clearTimeout(t)
  }, [agoraDaRoupa])
  // Quem deixa o app aberto de um dia para o outro (ou volta ao celular de
  // manhã) precisa de um relógio atualizado, senão o cartão nunca reaparece.
  useEffect(() => {
    const aoVoltar = () => document.visibilityState === 'visible' && setAgoraDaRoupa(new Date())
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [])
  const hojeDaRoupa = dataLocalDe(agoraDaRoupa)
  function dispensarRoupaDoDia() {
    gravarDispensada(hojeDaRoupa)
    setRoupaDispensadaEm(hojeDaRoupa)
  }
  const novaVersao = useNovaVersao()
  // Qual painel do trilho está aberto. Mora aqui, e não dentro do Rail, porque
  // os atalhos de teclado também precisam abrir e fechar esses painéis.
  const [railAberto, setRailAberto] = useState(null)
  // O que se digita fora de qualquer campo, para a captura começar com isso.
  // `vez` muda a cada tecla: duas letras iguais seguidas precisam chegar as
  // duas.
  const [digitadoParaCapturar, setDigitadoParaCapturar] = useState(null)
  const [mostrandoAtalhos, setMostrandoAtalhos] = useState(false)
  // Qual face do trabalho está aberta no painel lateral. Começa em Próximas
  // porque é a pergunta do dia a dia ("o que eu faço agora"); a Entrada se
  // anuncia sozinha pelo contador na aba quando tem algo esperando.
  const [abaTrabalho, setAbaTrabalho] = useState('proximas')
  const [editandoHorario, setEditandoHorario] = useState(false)

  // A tela principal: a Agenda (a casa do app) ou Projetos. As ferramentas do
  // trilho (Criar, Buscar, Anotações...) abrem por cima de qualquer uma.
  const [lugar, setLugar] = useState(lerLugarDaUrl)
  // O projeto que estava aberto quando a pessoa foi olhar a agenda: voltar a
  // Projetos devolve a ele, como a aba de um navegador que não perde a página.
  const ultimoProjetoRef = useRef(lugar.projeto)

  useEffect(() => {
    const aoVoltar = () => {
      const l = lerLugarDaUrl()
      if (l.tela === 'projetos') ultimoProjetoRef.current = l.projeto
      setLugar(l)
    }
    window.addEventListener('popstate', aoVoltar)
    return () => window.removeEventListener('popstate', aoVoltar)
  }, [])

  function irPara(tela, projeto = null) {
    const novo = { tela, projeto: tela === 'projetos' ? projeto : null }
    if (novo.projeto) gravarRecente(novo.projeto)
    if (lugar.tela === novo.tela && lugar.projeto === novo.projeto) return
    if (novo.tela === 'projetos') ultimoProjetoRef.current = novo.projeto
    window.history.pushState(novo, '', urlDoLugar(novo))
    setLugar(novo)
  }

  // Fechada a captura, a letra que a abriu não volta quando ela reabrir pelo
  // botão.
  useEffect(() => {
    if (railAberto !== 'add') setDigitadoParaCapturar(null)
  }, [railAberto])

  function verAgenda(vista) {
    setView(vista)
    irPara('agenda')
  }

  function abrirOuFechar(id) {
    setRailAberto((atual) => (atual === id ? null : id))
  }


  useAtalhos({
    criar: () => abrirOuFechar('add'),
    // Começar a digitar em qualquer lugar abre a captura já com a letra
    // digitada, sem precisar achar o botão.
    digitar: (texto) => {
      setRailAberto('add')
      setDigitadoParaCapturar((atual) => ({ texto, vez: (atual?.vez || 0) + 1 }))
    },
    // Entrada, Próximas, Aguardando e Revisão deixaram de ser painéis que
    // abrem e fecham: são abas do painel que já está aberto, então a tecla
    // seleciona em vez de alternar.
    entrada: () => setAbaTrabalho('entrada'),
    proximas: () => setAbaTrabalho('proximas'),
    // Projetos é uma tela, como a Agenda: a tecla vai e volta entre as duas.
    projetos: () => (lugar.tela === 'projetos' ? irPara('agenda') : irPara('projetos', ultimoProjetoRef.current)),
    aguardando: () => setAbaTrabalho('aguardando'),
    revisao: () => setAbaTrabalho('revisao'),
    notas: () => abrirOuFechar('notes'),
    buscar: () => abrirOuFechar('search'),
    // Pedir uma vista da agenda é pedir a agenda: de dentro de Projetos, a
    // tecla leva até ela.
    'vista-dia': () => verAgenda('day'),
    'vista-semana': () => verAgenda('week'),
    'vista-mes': () => verAgenda('month'),
    'vista-lista': () => verAgenda('list'),
    hoje: () => setReference(new Date()),
    anterior: () => setReference((r) => shiftReference(view, r, -1)),
    proximo: () => setReference((r) => shiftReference(view, r, 1)),
    ajuda: () => setMostrandoAtalhos((atual) => !atual),
  })
  const occupies = (event) => occupiesTime(event, calendarPrefs, presence)

  useLembretes({
    signedIn,
    config: configDeAvisos,
    deveAvisar: (event) => avisaDoEvento(event, calendarPrefs, presence),
  })
  const declined = (event) => isDeclined(event, presence)

  // O que outras pessoas marcaram nas suas agendas e ainda espera o "vou" ou
  // "não vou" — ver convitesNovos.js.
  const [convitesDispensados, setConvitesDispensados] = useState(lerDispensados)
  const convites = useConvitesNovos({
    signedIn,
    agendas: agendasVisiveis,
    prefs: calendarPrefs,
    presence,
    dispensados: convitesDispensados,
    avisar: configDeAvisos.ativo,
  })

  async function handleSetPresence(event, value) {
    // Marca na hora e grava depois: quem tocou no botão não precisa esperar a
    // rede para ver a própria escolha.
    setPresenceState(setPresence(event.id, value))
    setPresenceError(null)
    try {
      await setEventPresence(event, value)
      await reload()
    } catch (err) {
      // Agenda só de leitura, ou sem permissão de escrita: a escolha continua
      // valendo neste aparelho — é preciso dizer que só aqui.
      console.error('Não deu para gravar a presença no Google:', err)
      setPresenceError('A escolha foi guardada só neste aparelho: o Google não deixou gravar nesta agenda.')
    }
  }

  // Agenda nova criada pelo app: depois de criar, a lista é buscada de novo
  // (e não só acrescentada), para vir com a cor e o papel de acesso do Google.
  async function handleCriarAgenda({ nome, cor }) {
    const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone
    await createCalendar({ nome, cor, fuso })
    const cals = await listCalendars()
    const writable = cals.filter((c) => c.accessRole === 'owner' || c.accessRole === 'writer')
    setCalendars(writable)
    setAgendasVisiveis(cals)
    gravarCacheDeAgenda({ calendars: writable })
    setCalendarPrefs(loadCalendarPrefs(cals))
    await reload()
  }

  function handleCalendarPrefs(next) {
    setCalendarPrefs(next)
    saveCalendarPrefs(next)
  }

  // Trocar de tarefa com um foco rodando deixava o pomodoro preso a uma tarefa
  // que não é mais a selecionada, e o evento gravado no fim do bloco podia
  // levar o título errado. Agora a troca avisa e encerra o foco em andamento
  // antes de valer — sem isso, o vínculo entre a lista e o pomodoro é só de
  // aparência.
  function focoEmAndamento() {
    return focus.phase === 'focus' || focus.phase === 'break'
  }

  // A confirmação de trocar de tarefa com o foco rodando fica pendente aqui
  // em vez de usar window.confirm: o diálogo nativo aparece com a cara do
  // sistema operacional, sem o tema do app — o ConfirmDialog renderizado lá
  // embaixo é que decide, chamando applySwitch quando o usuário confirma.
  const [pendingSwitch, setPendingSwitch] = useState(null)

  function applySwitch(task, thenStart) {
    if (activeTask && task.id !== activeTask.id && focoEmAndamento()) focus.stop()
    setActiveTask(task)
    if (thenStart) focus.start(task)
  }

  function switchActiveTask(task, { thenStart = false } = {}) {
    if (activeTask && task.id !== activeTask.id && focoEmAndamento()) {
      setPendingSwitch({ task, thenStart })
      return
    }
    applySwitch(task, thenStart)
  }

  // Botão "Focar" do card da tarefa: seleciona e já inicia o bloco de 25min
  // num só clique. Clicar nele na própria tarefa que já está em foco só volta
  // para a tela cheia, em vez de reiniciar o tempo já andado.
  function handleFocusTask(task) {
    if (activeTask?.id === task.id && focoEmAndamento()) {
      focus.openImmersive()
      return
    }
    switchActiveTask(task, { thenStart: true })
  }

  // Todos os caminhos de concluir (lista, editor, tela de foco, agente) passam
  // por aqui, então é aqui que o registro na agenda entra — uma vez só.
  async function handleCompleteTask(task) {
    await completeTask(task.id, task.tasklistId)
    // A tarefa já está concluída: se o registro falhar, isso não pode desfazer
    // nem travar nada. Mas também não pode sumir calado, senão a pessoa acha
    // que tem um histórico que não existe.
    try {
      await createEvent(montarEventoDeConclusao(task))
      setRegistroError(null)
    } catch (err) {
      console.error('Não foi possível registrar a conclusão na agenda:', err)
      setRegistroError(`"${task.title}" foi concluída, mas não deu para registrar na agenda.`)
    }
    if (activeTask?.id === task.id) {
      // Também fecha um ciclo em 'done': concluir a tarefa ali mesmo (pelo
      // atalho da tela de foco) deve voltar para o repouso, não deixar a tela
      // presa esperando um "novo bloco" de uma tarefa que já acabou.
      if (focus.phase !== 'idle') focus.stop()
      setActiveTask(null)
    }
    await reload()
  }

  // ---------- Esclarecer a Entrada ----------
  //
  // Cada decisão é a mesma operação por baixo: mover a tarefa da Entrada para
  // a lista que corresponde ao que ela é, ajustando o título e as etiquetas
  // no caminho. Sair da Entrada é o que marca o item como processado — não há
  // estado "já pensei nisso" separado para esquecer de atualizar.
  const idDaLista = useCallback(
    (titulo) => acharLista(taskLists, titulo)?.id || '',
    [taskLists]
  )

  // A revisão semanal é sob demanda (useRevisao), mas o hook ainda precisa
  // ser chamado sempre na mesma posição do render — por isso mora aqui, antes
  // dos retornos antecipados de login, mesmo que os dados que ela usa só
  // fiquem completos depois que a conta carrega.
  const entradaVaziaAgora = !tasks.some(
    (t) => t.status !== 'completed' && Boolean(entradaId) && t.tasklistId === entradaId
  )
  // Rotinas e projetos pausados/concluídos não são cobrados por próxima ação
  // na revisão. A lista de projetos só é montada mais abaixo, então ela chega
  // ao hook por um ref atualizado a cada render.
  const foraDaCobrancaRef = useRef([])
  const lerForaDaCobranca = useCallback(() => foraDaCobrancaRef.current, [])
  const revisao = useRevisao({
    idProximas: idDaLista(LISTA_PROXIMAS),
    idAguardando: idDaLista(LISTA_AGUARDANDO),
    idAlgumDia: idDaLista(LISTA_ALGUM_DIA),
    entradaVazia: entradaVaziaAgora,
    occupies,
    schedule: workSchedule,
    foraDaCobranca: lerForaDaCobranca,
  })
  // A revisão guiada é uma tela própria (RevisaoGuiada.jsx). A etapa e as
  // decisões moram aqui, e não dentro dela, para sair um instante (abrir um
  // projeto, editar uma tarefa) e voltar de onde parou.
  const [revisaoAberta, setRevisaoAberta] = useState(false)
  const [etapaRevisao, setEtapaRevisao] = useState('entrada')
  const [decisoesRevisao, setDecisoesRevisao] = useState([])
  const [ultimaRevisao, setUltimaRevisao] = useState(() => lerUltimaRevisao())

  // Uma sugestão da revisão é só um atalho para o que o app já faz na mão —
  // remarcar é editar o prazo, "algum dia" é mover de lista, cobrar é criar
  // uma próxima ação. Nenhum caminho novo de gravar no Google.
  async function handleSugestaoDaRevisao({ acao, data, titulo, contexto, item }) {
    if (acao === 'remarcar') {
      await updateTask(item.task, { due: fromInputs(data) })
    } else if (acao === 'algum_dia') {
      await moverEsclarecido(item.task, LISTA_ALGUM_DIA, {})
      return
    } else if (acao === 'concluir') {
      await handleCompleteTask(item.task)
      return
    } else if (acao === 'cobrar' || acao === 'proxima_acao') {
      await createTask({
        title: titulo,
        contexto,
        projeto: item.projeto || item.task?.projeto || null,
        tasklistId: idDaLista(LISTA_PROXIMAS) || '@default',
      })
      // Cobrou, a espera recomeça a contar de hoje — senão a mesma pessoa
      // voltaria como "esperando há 19 dias" na revisão seguinte, mesmo já
      // tendo sido cobrada.
      if (acao === 'cobrar' && item.task?.aguardando) {
        await updateTask(item.task, { aguardando: { ...item.task.aguardando, desde: toDateInput(new Date()) } })
      }
    } else if (acao === 'reescrever') {
      // Só troca o título — a tarefa continua na mesma lista, com o mesmo
      // contexto e projeto que já tinha.
      await updateTask(item.task, { title: titulo })
    } else if (acao === 'reativar') {
      await moverEsclarecido(item.task, LISTA_PROXIMAS, titulo ? { title: titulo } : {})
      return
    } else if (acao === 'excluir') {
      await deleteTask(item.task)
    }
    await reload()
  }

  // O plano da semana é o mesmo time-blocking que a tela Próximas já
  // oferece (handleAgendarBloco) — só que a hora vem escolhida pela IA em
  // vez de "livre agora".
  async function handleAgendarPlano({ dia, hora, candidata }) {
    const start = fromInputs(dia, hora)
    const minutos = candidata.duracao || 30
    await handleAgendarBloco(candidata.task, { start, end: new Date(start.getTime() + minutos * 60000) })
  }

  async function moverEsclarecido(item, listaTitulo, patch) {
    const destino = idDaLista(listaTitulo)
    if (!destino) throw new Error(`a lista "${listaTitulo}" não existe na sua conta`)
    await moverTarefa(item, destino, patch)
    await reload()
  }

  function handleProximaAcao(item, { titulo, contexto, projeto, duracao, priority }) {
    return moverEsclarecido(item, LISTA_PROXIMAS, { title: titulo, contexto, projeto, duracao, priority })
  }

  // Aguardando e Algum dia mandando de volta para o jogo: mesma lista de
  // sempre, só que no sentido contrário. Contexto e projeto continuam
  // valendo — reativar não é recomeçar do zero —, mas a espera (quem, desde
  // quando) precisa sumir explicitamente: sem isso a tarefa voltaria para
  // Próximas ações carregando uma etiqueta "~ana" que não faz mais sentido lá.
  function handleReativar(task) {
    return moverEsclarecido(task, LISTA_PROXIMAS, { aguardando: null })
  }

  function handleAguardando(item, { titulo, quem }) {
    return moverEsclarecido(item, LISTA_AGUARDANDO, {
      title: titulo,
      // A data de hoje é o "desde quando" da espera: é ela que permite dizer
      // "parado há 12 dias" na revisão, em vez de um limbo sem idade.
      aguardando: { quem, desde: toDateInput(new Date()) },
    })
  }

  function handleAlgumDia(item, { titulo }) {
    return moverEsclarecido(item, LISTA_ALGUM_DIA, { title: titulo })
  }

  // Virou compromisso: entra no calendário e sai das listas. O calendário só
  // recebe o que tem hora marcada de verdade — é o que o mantém confiável.
  async function handleAgendarDaEntrada(item, { titulo, start, end, allDay = false }) {
    const calendario = findDefaultCalendar(calendars) || calendars[0]
    await createEvent({
      title: titulo,
      start,
      // Dia inteiro: `end` é o último dia (inclusive); createEvent converte.
      end: allDay ? end : new Date(start.getTime() + 60 * 60000),
      allDay,
      calendarId: calendario?.id || 'primary',
    })
    await deleteTask(item)
    await reload()
  }

  // Não pede ação nenhuma: vira anotação no Drive e deixa de ocupar espaço na
  // cabeça e na lista.
  async function handleReferencia(item, { titulo }) {
    notesState.createNote({ title: titulo, body: item.notesClean || '' })
    await deleteTask(item)
    await reload()
  }

  // Time-blocking da tela Agora: reserva o vão livre escolhido no Calendar
  // para a tarefa, do mesmo jeito que o bloco de foco reserva 25 minutos — a
  // diferença é que aqui quem escolhe a duração é a pessoa, não um relógio.
  // A tarefa continua existindo depois: o bloco é só o lembrete de quando
  // fazer, concluir continua sendo um gesto à parte.
  async function handleAgendarBloco(task, { start, end }) {
    const calendario = findDefaultCalendar(calendars) || calendars[0]
    const duracaoMax = (end - start) / 60000
    const minutos = Math.min(task.duracao || 30, duracaoMax)
    try {
      await createEvent({
        title: task.title,
        start,
        end: new Date(start.getTime() + minutos * 60000),
        calendarId: calendario?.id || 'primary',
      })
      setAgendaError(null)
      await reload()
    } catch (err) {
      console.error('Não deu para agendar o bloco:', err)
      setAgendaError(`Não deu para agendar "${task.title}": ${err.message}`)
    }
  }

  function handleWorkSchedule(next) {
    setWorkSchedule(next)
  }

  // Mudar de agenda, as três escolhas de série ("este", "este e os
  // seguintes", "todos") e a ordem certa das chamadas moram em salvarEvento —
  // aqui é só gravar e recarregar.
  async function handleSaveEvent(patch, escopo) {
    await salvarEvento(editingEvent, patch, escopo)
    await reload()
  }

  // Levar um compromisso que já existe para dentro de um projeto (ou tirar,
  // com null). Numa série vale só para esta ocorrência, como o "vou/não vou".
  async function vincularEventoAoProjeto(event, projetoId) {
    setAgendaError(null)
    try {
      await updateEvent(event, { projeto: projetoId || null })
      await reload()
    } catch (err) {
      console.error('Não deu para vincular o compromisso ao projeto:', err)
      setAgendaError('Não deu para vincular: esta agenda é só de leitura para você. Peça acesso de edição ou escreva a etiqueta do projeto (#projeto) no compromisso.')
      throw err
    }
  }

  async function handleDeleteEvent(escopo) {
    await excluirEvento(editingEvent, escopo)
    await reload()
  }

  // Compromisso → tarefa, e tarefa → compromisso. Nos dois sentidos o novo é
  // criado antes de o antigo sair: se o Google falhar no meio, sobra um a
  // mais, nunca um a menos. Se só a segunda parte falhar, a primeira já está
  // feita — o aviso vai para o topo da página e o editor fecha, para ninguém
  // tentar de novo e criar o mesmo item duas vezes.
  async function handleEventoParaTarefa(evento, { titulo, due, tirarDaAgenda }) {
    const base = tarefaDoEvento(evento)
    await createTask({
      ...base,
      title: titulo || base.title,
      due,
      tasklistId: idDaLista(LISTA_PROXIMAS) || '@default',
    })
    if (tirarDaAgenda) {
      try {
        // Uma ocorrência de série sai sozinha; a série continua.
        await excluirEvento(evento, 'este')
        setAgendaError(null)
      } catch (err) {
        console.error('Não deu para tirar o compromisso da agenda:', err)
        setAgendaError(`A tarefa "${titulo || base.title}" foi criada, mas não deu para tirar o compromisso da agenda: ${err.message}`)
      }
    }
    await reload()
  }

  async function handleTarefaParaEvento(task, { titulo, start, end, calendarId, tirarDaLista }) {
    await createEvent(eventoDaTarefa(task, { titulo, start, end, calendarId }))
    if (tirarDaLista) {
      try {
        if (activeTask?.id === task.id) {
          if (focus.phase !== 'idle') focus.stop()
          setActiveTask(null)
        }
        await deleteTask(task)
        setAgendaError(null)
      } catch (err) {
        console.error('Não deu para tirar a tarefa da lista:', err)
        setAgendaError(`O compromisso "${titulo || task.title}" foi agendado, mas não deu para tirar a tarefa da lista: ${err.message}`)
      }
    }
    await reload()
  }

  // Atualizar uma tarefa qualquer (não a do editor aberto) — o assistente do
  // projeto reescreve a próxima ação por aqui.
  async function atualizarTarefa(task, patch) {
    await updateTask(task, patch)
    await reload()
  }

  // A pasta no Drive para os anexos de uma tarefa ou nota: a do projeto dela
  // (criada na hora, se ainda não existe, e guardada na ficha) ou, sem
  // projeto, uma pasta comum para o que é avulso.
  async function garantirPastaPara(projetoId, semProjeto = 'Sem projeto') {
    const ficha = projetoId ? projetosState.projetos.find((p) => p.id === projetoId) : null
    const alvo = ficha || (projetoId ? { id: projetoId, nome: projetoId } : { id: '_avulsos', nome: semProjeto })
    const { pasta, nova } = await pastaDoProjeto(alvo)
    if (ficha && (nova || ficha.pasta?.id !== pasta.id)) projetosState.salvarProjeto({ id: ficha.id, pasta })
    return pasta
  }

  async function handleSaveTask(patch) {
    await updateTask(editingTask, patch)
    await reload()
  }

  async function handleDeleteTask() {
    if (activeTask?.id === editingTask.id) {
      if (focus.phase !== 'idle') focus.stop()
      setActiveTask(null)
    }
    await deleteTask(editingTask)
    await reload()
  }

  async function handleReopenTask() {
    await reopenTask(editingTask)
    await reload()
  }

  // Excluir recebendo a tarefa por parâmetro, para quem age sobre um item que
  // não está no modal de edição — hoje, a tela da Entrada mandando algo para
  // o lixo.
  async function handleExcluirTarefa(task) {
    if (activeTask?.id === task.id) {
      if (focus.phase !== 'idle') focus.stop()
      setActiveTask(null)
    }
    await deleteTask(task)
    await reload()
  }

  // Toda etiqueta usada vira projeto com ficha (situação, resultado, pasta).
  // Só depois da leitura do Drive: antes, a ficha pode existir e só ainda
  // não ter chegado a este aparelho. Fica antes dos retornos de login abaixo
  // porque é um efeito (hooks não podem depender de condição).
  const etiquetasSemFicha = (() => {
    const comFicha = new Set(projetosState.projetos.map((p) => p.id))
    const usadas = [...tasks.map((t) => t.projeto), ...notesState.notes.map((n) => n.projeto)].filter(Boolean)
    return [...new Set(usadas)].filter((id) => !comFicha.has(id)).sort().join(',')
  })()
  useEffect(() => {
    if (projetosState.carregado && etiquetasSemFicha) projetosState.garantirFichas(etiquetasSemFicha.split(','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projetosState.carregado, etiquetasSemFicha])

  // Quem sabe se há login possível é o próprio módulo de autenticação: ele
  // pergunta ao Worker antes de olhar para a variável do build.
  if (authStatus === 'unconfigured') {
    return (
      <div className="app-shell">
        <div className="card">
          <h2>Configuração necessária</h2>
          <p className="muted">
            Configure o login no Worker (<code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code> e{' '}
            <code>SESSION_SECRET</code>) ou defina <code>VITE_GOOGLE_CLIENT_ID</code> no build. O README
            explica os dois caminhos.
          </p>
        </div>
      </div>
    )
  }

  if (!signedIn) {
    return (
      <div className="app-shell">
        <div className="card" style={{ textAlign: 'center' }}>
          <Logo size={72} />
          <h2 style={{ marginTop: 12 }}>Segundo Cérebro</h2>
          <p className="muted">Conecte sua conta Google para ver sua agenda e tarefas.</p>
          {loginError && (
            <Banner tone="error">
              <strong>O login não foi concluído.</strong>
              <div style={{ marginTop: 4 }}>{loginError.texto}</div>
              <div className="muted" style={{ marginTop: 6, fontSize: 11 }}>código: {loginError.codigo}</div>
            </Banner>
          )}
          {/* O botão só libera quando o script do Google está de pé: no celular
              ele chega depois da tela, e clicar antes não abria login nenhum. */}
          <button className="primary" onClick={signIn} disabled={authStatus !== 'ready'}>
            {authStatus === 'ready' ? 'Entrar com o Google' : 'Preparando o login...'}
          </button>
          {authStatus === 'unavailable' && (
            <div style={{ marginTop: 12 }}>
              <p className="muted">
                O login do Google não carregou. Verifique a conexão e tente de novo.
              </p>
              <button onClick={retryAuth}>Tentar de novo</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // O que está esperando decisão: tudo que ainda mora na Entrada. Não há
  // marca de "processado" — sair da lista É o processamento.
  const naEntrada = (t) => Boolean(entradaId) && t.tasklistId === entradaId
  const itensDaEntrada = tasks.filter((t) => t.status !== 'completed' && naEntrada(t))

  const idAguardando = idDaLista(LISTA_AGUARDANDO)
  const idAlgumDia = idDaLista(LISTA_ALGUM_DIA)
  const idProximas = idDaLista(LISTA_PROXIMAS)
  const naAguardando = (t) => Boolean(idAguardando) && t.tasklistId === idAguardando
  const noAlgumDia = (t) => Boolean(idAlgumDia) && t.tasklistId === idAlgumDia

  // A lista de tarefas mostra o que já foi decidido como próxima ação — não
  // tudo que não está na Entrada. Aguardando e Algum dia têm tela própria:
  // deixar os três juntos devolveria exatamente o amontoado que separar em
  // listas existe para desfazer. Tarefas fora do método (as antigas listas
  // "Prioridade ...", de antes desta reforma) continuam aparecendo aqui —
  // migrar é escolha de quem usa, não deste filtro.
  const tarefasEsclarecidas = tasks.filter((t) => !naEntrada(t) && !naAguardando(t) && !noAlgumDia(t))
  // Uma tarefa com projeto já tem casa própria no painel Projetos — deixá-la
  // também em Próximas ações duplicava a mesma tarefa nas duas telas. O Dia e
  // a Semana continuam mostrando `tarefasEsclarecidas` inteira: ali o que
  // importa é o prazo, não em qual aba a tarefa mora.
  const tarefasSemProjeto = tarefasEsclarecidas.filter((t) => !t.projeto)
  const tarefasAguardando = tasks.filter((t) => t.status !== 'completed' && naAguardando(t))
  const tarefasAlgumDia = tasks.filter((t) => t.status !== 'completed' && noAlgumDia(t))

  // Os contextos e os projetos que a pessoa já usa viram os botões da tela de
  // esclarecer, em vez de uma lista inventada por mim: o vocabulário é dela.
  const contextosUsados = [...new Set(tasks.map((t) => t.contexto).filter(Boolean))].sort()
  // A lista completa de projetos: fichas + etiquetas soltas (ver
  // listarProjetos). Os seletores de projeto oferecem só os que não
  // terminaram — o concluído continua existindo, mas não é lugar de ação nova.
  const listaDeProjetos = listarProjetos({
    registros: projetosState.projetos,
    tasks,
    notes: notesState.notes,
    idProximas,
  })
  foraDaCobrancaRef.current = projetosForaDaCobranca(listaDeProjetos)
  const projetosEmAberto = listaDeProjetos.filter((p) => p.situacao !== 'concluido')
  const projetosUsados = projetosEmAberto.map((p) => p.id).sort()

  // Um projeto ativo sem nenhuma tarefa em Próximas ações parou de andar sem
  // ninguém perceber — é o único sinal do método que não aparece sozinho em
  // lugar nenhum da tela (atraso já pula aos olhos; isto não). Pausado e
  // concluído ficam de fora: não ter próxima ação é o que eles significam.
  // Só conta projeto que tem alguma tarefa em aberto ou ficha própria — uma
  // etiqueta que só existe numa anotação não é um projeto parado.
  const projetosParados = listaDeProjetos
    .filter((p) => p.semProximaAcao && (p.pendentes > 0 || !p.implicito))
    .map((p) => p.id)

  function abrirRevisao() {
    setRailAberto(null)
    setRevisaoAberta(true)
  }

  // De qualquer lugar (a revisão, uma anotação, a aba Próximas) para a página
  // do projeto: o que estiver por cima fecha — a revisão guarda a etapa e as
  // decisões — e a tela de Projetos abre nele.
  function abrirProjeto(id) {
    setRevisaoAberta(false)
    setRailAberto(null)
    irPara('projetos', id)
  }

  async function mudarSituacaoDoProjeto(id, situacao) {
    projetosState.salvarProjeto({ id, situacao })
  }

  // Fechar a revisão deixa um registro que atravessa aparelhos (a anotação,
  // que sincroniza pelo Drive) e a data que alimenta "última revisão há N
  // dias". Depois disso, a próxima revisão começa do zero.
  async function concluirRevisao() {
    const agora = new Date()
    const { title, body } = textoDaRevisao(
      { numeros: revisao.numeros, comentario: revisao.comentario, decisoes: decisoesRevisao },
      agora
    )
    notesState.createNote({ title, body })
    gravarUltimaRevisao(agora)
    setUltimaRevisao(agora.toISOString())
    setDecisoesRevisao([])
    setEtapaRevisao('entrada')
    revisao.limpar()
    setRevisaoAberta(false)
  }

  function abrirNota(id) {
    notesState.setSelectedId(id)
    setRailAberto('notes')
  }

  // A anotação abre por cima da tela de Projetos; fechá-la devolve a pessoa
  // ao projeto, que nunca saiu de baixo dela.
  function novaNotaNoProjeto(projeto) {
    notesState.createNote({ projeto })
    setRailAberto('notes')
  }

  const tools = [
    {
      id: 'add',
      label: 'Criar',
      // Desenhado, e não o caractere "+": glifo de texto muda de peso e de
      // forma conforme a fonte, e ficava fino e torto ao lado da lupa.
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      ),
      tecla: 'c',
      // No trilho de mesa, criar é a ação de maior destaque (o equivalente ao
      // FAB do MD3) — ganha a cor de primária mesmo parada, diferente das
      // outras ferramentas. Na barra inferior do celular esse realce não
      // entra (ver CSS): ali os quatro itens formam uma barra de abas, e dar
      // destaque fixo a um deles confundiria com o indicador de selecionado.
      primary: true,
      // Sem onDone: o painel fica aberto depois de criar, porque a
      // confirmação com "Desfazer" precisa continuar visível, e uma captura
      // costuma vir em rajada — fechar sozinho atrapalharia as duas coisas.
      render: () => (
        <QuickAdd
          calendars={calendars}
          proximasTasklistId={idProximas}
          onCapture={handleCapture}
          onCreateEvent={handleCreateEvent}
          onCreateTask={handleCreateTask}
          onDesfazerEvento={handleDesfazerEventoRapido}
          onDesfazerTarefa={handleDesfazerTarefaRapida}
          digitado={digitadoParaCapturar}
        />
      ),
    },
    {
      id: 'search',
      label: 'Buscar',
      tecla: 'b',
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <line x1="21" y1="21" x2="15.5" y2="15.5" />
        </svg>
      ),
      render: (close) => (
        <SearchPanel
          tasks={tasks}
          onSelectEvent={setEditingEvent}
          onSelectTask={setEditingTask}
          close={close}
        />
      ),
    },
    // Agenda e Projetos são destinos, não ferramentas: trocam a tela
    // principal em vez de abrir uma janela por cima, e o trilho marca onde a
    // pessoa está. Projetos vivia como janela e ficava esquecido — fechava
    // no primeiro clique fora e nunca era o lugar onde se estava.
    {
      id: 'agenda',
      label: 'Agenda',
      destino: true,
      atual: lugar.tela === 'agenda',
      onSelect: () => irPara('agenda'),
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <line x1="3.5" y1="10" x2="20.5" y2="10" />
          <line x1="8" y1="3" x2="8" y2="7" />
          <line x1="16" y1="3" x2="16" y2="7" />
        </svg>
      ),
    },
    {
      id: 'projetos',
      label: 'Projetos',
      destino: true,
      atual: lugar.tela === 'projetos',
      // Já em Projetos, o botão volta ao Início dos projetos (como tocar de
      // novo na aba de um app); vindo da agenda, devolve ao projeto que
      // estava aberto.
      onSelect: () => (lugar.tela === 'projetos' ? irPara('projetos', null) : irPara('projetos', ultimoProjetoRef.current)),
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        </svg>
      ),
      tecla: 'p',
    },
    {
      id: 'notes',
      label: 'Anotações',
      // Anotação de caso é texto longo: precisa de largura para ser lida.
      wide: true,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="14" y2="17" />
        </svg>
      ),
      tecla: 'n',
      render: () => (
        <Notes
          notesState={notesState}
          projetos={projetosEmAberto}
          calendars={calendars}
          taskLists={taskLists}
          onCreateEvent={handleCreateEvent}
          onCreateTask={handleCreateTask}
          onAbrirProjeto={abrirProjeto}
          garantirPasta={(projetoId) => garantirPastaPara(projetoId, 'Anotações')}
        />
      ),
    },
    {
      id: 'guarda-roupa',
      label: 'Guarda-roupa',
      // Uma grade de fotos pede a tela, como as Anotações e os Projetos.
      wide: true,
      icon: (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 8a2 2 0 1 0-2-2" />
          <path d="M12 8v2l8.5 6a1.5 1.5 0 0 1-.9 2.7H4.4a1.5 1.5 0 0 1-.9-2.7L12 10" />
        </svg>
      ),
      render: () => <GuardaRoupa guardaRoupa={guardaRoupa} />,
    },
  ]

  const emProjetos = lugar.tela === 'projetos'
  const telaDeProjetos = (
    <ProjetosPainel
      abertoId={lugar.projeto}
      onAbrir={(id) => irPara('projetos', id)}
      lista={listaDeProjetos}
      projetosState={projetosState}
      tasks={tasks}
      notes={notesState.notes}
      ids={{ idProximas, idAguardando, idAlgumDia, idEntrada: entradaId }}
      onEditarTarefa={setEditingTask}
      onConcluirTarefa={handleCompleteTask}
      onAbrirNota={abrirNota}
      onNovaNota={novaNotaNoProjeto}
      onCreateEvent={handleCreateEvent}
      onCreateTask={handleCreateTask}
      buscarEventos={listAllEvents}
      buscarConcluidas={listCompletedTasks}
      onEditarEvento={setEditingEvent}
      onVincularEvento={vincularEventoAoProjeto}
      onAtualizarTarefa={atualizarTarefa}
      onSalvarAnotacao={(projeto, { title, body }) => notesState.createNote({ title, body, projeto })}
    />
  )

  // A Entrada é a mesma na aba do painel e na primeira etapa da revisão.
  const elementoEntrada = (
    <Entrada
      itens={itensDaEntrada}
      contextos={contextosUsados}
      projetos={projetosUsados}
      onProximaAcao={handleProximaAcao}
      onAguardando={handleAguardando}
      onAgendar={handleAgendarDaEntrada}
      onAlgumDia={handleAlgumDia}
      onReferencia={handleReferencia}
      onConcluir={handleCompleteTask}
      onExcluir={handleExcluirTarefa}
    />
  )

  // O que venceu e ainda está em jogo (fora de Aguardando e Algum dia, que
  // têm etapa própria na revisão).
  const tarefasAtrasadas = tasks.filter(
    (t) => t.status !== 'completed' && isOverdueTask(t) && !naAguardando(t) && !noAlgumDia(t) && !naEntrada(t)
  )

  // As quatro faces do mesmo material, no painel que fica sempre aberto ao
  // lado da agenda. A ordem é a do método: o que chegou, o que fazer, o que
  // espera alguém, e o olhar de fim de semana por cima de tudo.
  // O filtro por agenda vale para todas as vistas. Com uma agenda escolhida,
  // as tarefas saem de cena: elas não pertencem a agenda nenhuma, e a
  // pergunta ali é "o que está marcado nesta agenda".
  const agendaSelecionada = agendasVisiveis.find((c) => c.id === agendaFiltro) || null
  const eventosVisiveis = filtrarPorAgenda(events, agendaSelecionada?.id)
  const semTarefasSeFiltrado = (lista) => (agendaSelecionada ? [] : lista)

  const abasDoTrabalho = [
    {
      id: 'entrada',
      label: 'Entrada',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12h4l2 3h4l2-3h4" />
          <path d="M4 12v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
          <path d="M4 12 6 4h12l2 8" />
        </svg>
      ),
      // O contador é o convite: uma Entrada com itens parados é o sinal de
      // que há coisa não decidida, e é o único número do app que pede ação.
      badge: itensDaEntrada.length,
      render: () => elementoEntrada,
    },
    {
      id: 'proximas',
      label: 'Próximas',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M10 8l4 4-4 4" />
        </svg>
      ),
      render: () => (
        <Backlog
          tasks={tarefasSemProjeto}
          events={events}
          occupies={occupies}
          schedule={workSchedule}
          focusEvents={focusEvents}
          activeTaskId={activeTask?.id}
          focusingTaskId={focoEmAndamento() ? activeTask?.id : null}
          onFocus={handleFocusTask}
          onComplete={handleCompleteTask}
          onEdit={setEditingTask}
          onAgendar={handleAgendarBloco}
          showCompleted={showCompleted}
          onToggleShowCompleted={setShowCompleted}
          projetos={proximosPassos(listaDeProjetos)}
          onAbrirProjeto={abrirProjeto}
        />
      ),
    },
    {
      id: 'aguardando',
      label: 'Aguardando',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      ),
      render: () => (
        <Aguardando
          aguardando={tarefasAguardando}
          algumDia={tarefasAlgumDia}
          onReativar={handleReativar}
          onConcluir={handleCompleteTask}
        />
      ),
    },
    {
      id: 'revisao',
      label: 'Revisão',
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="4" width="12" height="16" rx="2" />
          <path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      ),
      render: () => (
        <Revisao numeros={revisao.numeros} ultimaRevisao={ultimaRevisao} onAbrir={abrirRevisao} />
      ),
    },
  ]

  return (
    <div className="app-shell">
      {/* No computador, a barra superior do MD3: saudação, período e as
          configurações na mesma linha. No celular o período desce para a
          linha de baixo e as configurações ficam no rodapé (ver CSS). */}
      <div className="app-topo">
        <div className="app-head-title">
          <Logo size={30} />
          <div>
            <h2>{greeting()}</h2>
            <div className="muted app-head-sub">Segundo Cérebro</div>
          </div>
        </div>

        {!emProjetos && (
        <PeriodBar
          view={view}
          onChangeView={setView}
          reference={reference}
          onPrev={() => setReference((r) => shiftReference(view, r, -1))}
          onNext={() => setReference((r) => shiftReference(view, r, 1))}
          onToday={() => setReference(new Date())}
        />
        )}

        {/* O filtro de agenda mora na barra de cima, junto da troca de vista:
            numa linha própria entre a barra e a agenda ele comia uns 40px da
            altura, e no computador isso fazia a semana não caber na tela. */}
        {!emProjetos && agendasVisiveis.length > 1 && (
          <div className="filtro-agendas">
            <SeletorDeAgenda
              agendas={agendasVisiveis}
              valor={agendaSelecionada?.id || null}
              onChange={setAgendaFiltro}
              rotulo="Mostrando"
              rotuloTodas="Todas as agendas"
            />
            {agendaSelecionada && (
              <button type="button" className="filtro-agendas-limpar" onClick={() => setAgendaFiltro(null)}>
                Ver todas
              </button>
            )}
          </div>
        )}

        <div className="app-topo-acoes">
          <button type="button" onClick={() => setShowCalendarSettings(true)}>Agendas</button>
          <button type="button" onClick={() => setEditandoHorario(true)}>Horário</button>
          <button type="button" onClick={signOut}>Sair</button>
        </div>
      </div>

      <div className={`workspace workspace--${emProjetos ? 'projetos' : view}`}>
        {/* Em Projetos a tela inteira é do projeto: o painel de Trabalho sai
            de cena, porque a página do projeto já traz as tarefas dele e
            precisa da largura. */}
        {emProjetos ? (
          <div className="workspace-main">
            <ErrorBoundary key="projetos">{telaDeProjetos}</ErrorBoundary>
          </div>
        ) : (
        <>
        <div className="workspace-main">
          {/* `key={view}` reseta o limite de erro ao trocar de aba: um erro na
              Semana não deve continuar bloqueando depois de voltar para o Dia. */}

          {/* A roupa do dia é a de hoje: só na tela inicial (o Dia de hoje),
              não ao folhear outros dias, e só de manhã cedo. */}
          {view === 'day' && isSameDay(reference, new Date()) && roupaDoDiaVisivel(agoraDaRoupa, hojeDaRoupa, roupaDispensadaEm) && (
            <RoupaDoDia
              look={lookDoDia(guardaRoupa.looks, hojeDaRoupa)}
              onFechar={dispensarRoupaDoDia}
              pecas={guardaRoupa.pecas}
              temPecas={guardaRoupa.pecas.length > 0}
              onResponder={guardaRoupa.responderLook}
              onAbrirGuardaRoupa={() => setRailAberto('guarda-roupa')}
            />
          )}

          {view === 'day' && (
            <ConvitesNovos
              convites={convites}
              onSetPresence={handleSetPresence}
              onDispensar={(event) => setConvitesDispensados(dispensarConvite(event))}
              onAbrir={setEditingEvent}
            />
          )}

          <ErrorBoundary key={view}>
          {view === 'day' && (
            <DayView
              date={reference}
              events={eventosVisiveis}
              tasks={semTarefasSeFiltrado(tarefasEsclarecidas)}
              onSelectEvent={setEditingEvent}
              onSelectTask={setEditingTask}
              occupies={occupies}
              declined={declined}
              isInfo={(e) => isInformational(e, calendarPrefs)}
              asksPresence={(e) => needsPresence(e, calendarPrefs)}
              presenceOf={(e) => presenceOf(e, presence)}
              onSetPresence={handleSetPresence}
              schedule={workSchedule}
            />
          )}
          {view === 'week' && (
            <WeekView
              reference={reference}
              events={eventosVisiveis}
              tasks={semTarefasSeFiltrado(tasks)}
              onSelectDay={openDay}
              onSelectEvent={setEditingEvent}
              onSelectTask={setEditingTask}
              occupies={occupies}
              declined={declined}
              isInfo={(e) => isInformational(e, calendarPrefs)}
              schedule={workSchedule}
            />
          )}
          {view === 'month' && (
            <MonthView
              reference={reference}
              events={eventosVisiveis}
              tasks={semTarefasSeFiltrado(tasks)}
              onSelectDay={openDay}
              onSelectEvent={setEditingEvent}
              onSelectTask={setEditingTask}
              occupies={occupies}
              declined={declined}
            />
          )}
          {view === 'list' && (
            <ListaView
              reference={reference}
              events={eventosVisiveis}
              agenda={agendaSelecionada}
              onSelectEvent={setEditingEvent}
              declined={declined}
            />
          )}
          </ErrorBoundary>
        </div>
        <Trabalho abas={abasDoTrabalho} abaAtiva={abaTrabalho} onAbaChange={setAbaTrabalho} />
        </>
        )}

        <Rail tools={tools} openId={railAberto} onOpenChange={setRailAberto} />
      </div>

      <FocusOverlay focus={focus} onCompleteTask={handleCompleteTask} />

      {novaVersao && (
        <Banner tone="info" actionLabel="Atualizar" onAction={() => window.location.reload()}>
          Há uma versão nova do app publicada. Atualize para usar as últimas melhorias.
        </Banner>
      )}

      {capturaDaUrl && (
        <Banner tone="info" actionLabel="Entendi" onAction={() => setCapturaDaUrl(null)}>
          Capturado: "{capturaDaUrl}"
        </Banner>
      )}

      {capturasPendentes > 0 && (
        <Banner tone="warning" actionLabel="Tentar agora" onAction={descarregarFila}>
          {capturasPendentes === 1
            ? '1 captura ainda não subiu — está guardada neste aparelho e sobe sozinha quando a rede voltar.'
            : `${capturasPendentes} capturas ainda não subiram — estão guardadas neste aparelho e sobem sozinhas quando a rede voltar.`}
        </Banner>
      )}

      {projetosParados.length > 0 && (
        <Banner
          tone="warning"
          // Leva aonde se resolve: o projeto, quando é um só; o Início dos
          // projetos, quando são vários. Já estando lá, o botão sobra.
          actionLabel={emProjetos && lugar.projeto === (projetosParados.length === 1 ? projetosParados[0] : null) ? undefined : 'Abrir'}
          onAction={() => irPara('projetos', projetosParados.length === 1 ? projetosParados[0] : null)}
        >
          {projetosParados.length === 1
            ? `O projeto #${projetosParados[0]} não tem nenhuma próxima ação — parou de andar sem avisar.`
            : `${projetosParados.length} projetos sem próxima ação nenhuma (${projetosParados.map((p) => `#${p}`).join(', ')}) — pararam de andar sem avisar.`}
        </Banner>
      )}

      {presenceError && (
        <Banner tone="warning" actionLabel="Entendi" onAction={() => setPresenceError(null)}>
          {presenceError}
        </Banner>
      )}

      {registroError && (
        <Banner tone="warning" actionLabel="Entendi" onAction={() => setRegistroError(null)}>
          {registroError}
        </Banner>
      )}

      {agendaError && (
        <Banner tone="warning" actionLabel="Entendi" onAction={() => setAgendaError(null)}>
          {agendaError}
        </Banner>
      )}

      {loadError && (
        <Banner tone="error" actionLabel="Tentar de novo" onAction={reload}>
          Não deu para carregar a agenda: {loadError}
        </Banner>
      )}

      {revisao.error && (
        <Banner tone="warning" actionLabel="Entendi" onAction={revisao.dismissError}>
          {revisao.error}
        </Banner>
      )}

      {new Date().getDay() === 5 && revisaoAtrasada(ultimaRevisao) && !revisaoAberta && (
        <Banner tone="info" actionLabel="Começar revisão" onAction={abrirRevisao}>
          É sexta — bom momento para revisar a semana.
        </Banner>
      )}

      {revisaoAberta && (
        <RevisaoGuiada
          revisao={revisao}
          etapa={etapaRevisao}
          onEtapa={setEtapaRevisao}
          decisoes={decisoesRevisao}
          onDecisao={(d) => setDecisoesRevisao((atual) => [...atual, d])}
          contagens={{
            entrada: itensDaEntrada.length,
            acoes: tarefasAtrasadas.length,
            aguardando: tarefasAguardando.length,
            projetos: listaDeProjetos.filter((p) => p.semProximaAcao).length,
            algumdia: 0,
          }}
          elementoEntrada={elementoEntrada}
          elementoAguardando={
            <Aguardando aguardando={tarefasAguardando} onReativar={handleReativar} onConcluir={handleCompleteTask} mostrar="aguardando" />
          }
          elementoAlgumDia={
            <Aguardando algumDia={tarefasAlgumDia} onReativar={handleReativar} onConcluir={handleCompleteTask} mostrar="algumDia" />
          }
          tarefasAtrasadas={tarefasAtrasadas}
          onEditarTarefa={setEditingTask}
          onConcluirTarefa={handleCompleteTask}
          projetos={listaDeProjetos.filter((p) => p.situacao === 'ativo')}
          onAbrirProjeto={abrirProjeto}
          onSituacaoProjeto={mudarSituacaoDoProjeto}
          onAplicar={handleSugestaoDaRevisao}
          onAgendarPlano={handleAgendarPlano}
          onConcluir={concluirRevisao}
          onFechar={() => setRevisaoAberta(false)}
        />
      )}

      {loading && <p className="muted">Atualizando...</p>}

      {editandoHorario && (
        <HorarioTrabalho
          schedule={workSchedule}
          onChange={handleWorkSchedule}
          onClose={() => setEditandoHorario(false)}
        />
      )}

      {showCalendarSettings && (
        <CalendarSettings
          calendars={calendars}
          prefs={calendarPrefs}
          onChange={handleCalendarPrefs}
          onCriarAgenda={handleCriarAgenda}
          avisos={configDeAvisos}
          onAvisos={(c) => {
            setConfigDeAvisos(c)
            gravarConfigDeAvisos(c)
          }}
          onClose={() => setShowCalendarSettings(false)}
        />
      )}

      {editingEvent && (
        <EventEditor
          event={editingEvent}
          calendars={calendars}
          projetos={projetosEmAberto}
          carregarSerie={carregarSerie}
          onSave={handleSaveEvent}
          onDelete={handleDeleteEvent}
          onVirarTarefa={(dados) => handleEventoParaTarefa(editingEvent, dados)}
          onClose={() => setEditingEvent(null)}
        />
      )}

      {editingTask && (
        <TaskEditor
          task={editingTask}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
          onReopen={handleReopenTask}
          onComplete={() => handleCompleteTask(editingTask)}
          onClose={() => setEditingTask(null)}
          contextos={contextosUsados}
          projetos={projetosUsados}
          onSalvarAnexos={async (notes) => {
            await updateTask(editingTask, { notes })
            reload()
          }}
          garantirPasta={(projetoId) => garantirPastaPara(projetoId)}
          calendars={calendars}
          onAgendar={(dados) => handleTarefaParaEvento(editingTask, dados)}
        />
      )}

      {pendingSwitch && (
        <ConfirmDialog
          title="Trocar de tarefa?"
          message="Trocar de tarefa agora encerra o foco em andamento (o bloco em curso não é gravado)."
          confirmLabel="Trocar mesmo assim"
          danger
          onConfirm={() => {
            const pending = pendingSwitch
            setPendingSwitch(null)
            applySwitch(pending.task, pending.thenStart)
          }}
          onCancel={() => setPendingSwitch(null)}
        />
      )}

      {mostrandoAtalhos && <ShortcutsOverlay onClose={() => setMostrandoAtalhos(false)} />}

      {/* Configuração e sair não competem por atenção com o trabalho: ficam no
          rodapé, discretos, onde se procura por configuração quando se
          precisa — não no cabeçalho, ao lado do que importa todo dia. */}
      <div className="app-footer">
        <button onClick={() => setShowCalendarSettings(true)}>Agendas</button>
        <button onClick={() => setEditandoHorario(true)}>Horário</button>
        <button onClick={signOut}>Sair</button>
      </div>
    </div>
  )
}
