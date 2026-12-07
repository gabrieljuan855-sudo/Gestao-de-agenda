import { describe, expect, it } from 'vitest'
import { registrarRecente } from './projetosRecentes.js'

describe('registrarRecente', () => {
  it('põe o aberto agora na frente, sem repetir', () => {
    expect(registrarRecente(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c'])
    expect(registrarRecente([], 'x')).toEqual(['x'])
  })

  it('guarda no máximo o limite, descartando o mais antigo', () => {
    expect(registrarRecente(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b'])
  })

  it('ignora lixo do armazenamento e id inválido', () => {
    expect(registrarRecente(['a', 3, null, ''], 'b')).toEqual(['b', 'a'])
    expect(registrarRecente(['a'], '')).toEqual(['a'])
    expect(registrarRecente('quebrado', 'a')).toEqual(['a'])
  })
})
