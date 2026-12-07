// Os projetos abertos por último neste aparelho, para o "Continuar de onde
// parei" do Início dos Projetos. Fica no aparelho, e não na ficha: abrir um
// projeto só para olhar não é atividade, e gravar no Drive a cada clique
// mexeria no `updatedAt` e na mescla entre aparelhos à toa.
const CHAVE = 'gestao-agenda:projetos-recentes'
const MAXIMO = 8

// Pura: o aberto agora vai para a frente, sem repetir.
export function registrarRecente(lista, id, maximo = MAXIMO) {
  if (typeof id !== 'string' || !id) return Array.isArray(lista) ? lista : []
  const limpa = (Array.isArray(lista) ? lista : []).filter((x) => typeof x === 'string' && x && x !== id)
  return [id, ...limpa].slice(0, maximo)
}

export function lerRecentes() {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) || '[]')
    return Array.isArray(bruto) ? bruto.filter((x) => typeof x === 'string' && x) : []
  } catch {
    return []
  }
}

export function gravarRecente(id) {
  const lista = registrarRecente(lerRecentes(), id)
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista))
  } catch {
    // Navegação privada ou sem espaço: o Início cai na ordem por atividade.
  }
  return lista
}
