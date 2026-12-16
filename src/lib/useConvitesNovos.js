import { useEffect, useState } from 'react'
import { listAllEvents } from './googleApi.js'
import { addDays } from './dates.js'
import { mostrar, avisosSuportados } from './useLembretes.js'
import {
  JANELA_DIAS,
  meusEmails,
  convitesParaDecidir,
  convitesParaAvisar,
  lerAvisados,
  registrarAvisados,
  textoDoConvite,
} from './convitesNovos.js'

// Os compromissos que outra pessoa marcou, buscados à parte: os eventos da
// tela são só o período aberto, e o ponto é ver com antecedência o que foi
// marcado para daqui a três semanas.
const BUSCA_A_CADA_MS = 10 * 60 * 1000

export default function useConvitesNovos({ signedIn, agendas, prefs, presence, dispensados, avisar, versao }) {
  const [eventos, setEventos] = useState([])

  useEffect(() => {
    if (!signedIn) return undefined
    let vivo = true
    async function buscar() {
      try {
        const agora = new Date()
        const lista = await listAllEvents({ timeMin: agora, timeMax: addDays(agora, JANELA_DIAS) })
        if (vivo) setEventos(lista)
      } catch (err) {
        // Falhar aqui não pode derrubar a tela: é um aviso a mais, não a agenda.
        console.error('Não deu para buscar os compromissos novos:', err)
      }
    }
    buscar()
    const timer = setInterval(buscar, BUSCA_A_CADA_MS)
    return () => {
      vivo = false
      clearInterval(timer)
    }
  }, [signedIn, versao])

  const eu = meusEmails(agendas)
  const convites = convitesParaDecidir(eventos, { eu, prefs, presence, dispensados })
  const assinatura = convites.map((e) => `${e.calendarId}|${e.id}`).join(',')

  // Notificação do sistema só para o que apareceu desde a última vez, e só
  // com os avisos ligados e a permissão já dada (pedir permissão é do painel
  // de avisos, não de um efeito que roda sozinho).
  useEffect(() => {
    if (eventos.length === 0) return
    const avisados = lerAvisados()
    if (avisados === null) {
      registrarAvisados(convites)
      return
    }
    const novos = convitesParaAvisar(convites, avisados)
    if (novos.length === 0) return
    registrarAvisados(novos)
    if (!avisar || !avisosSuportados() || Notification.permission !== 'granted') return
    const { titulo, corpo } = textoDoConvite(novos)
    mostrar(titulo, { body: corpo, icon: '/icon-192.png', tag: 'convites-novos' }).catch(() => {})
  }, [assinatura]) // só quando a lista muda, não a cada redesenho

  return convites
}
