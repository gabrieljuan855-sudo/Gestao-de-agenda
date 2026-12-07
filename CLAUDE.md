# Segundo Cérebro

App pessoal de agenda e tarefas organizado pelo método GTD, ligado ao Google
Calendar e ao Google Tasks, com anotações sincronizadas pelo Drive e recursos
de IA pelo Gemini.

## Como trabalhar aqui

### Implantar sempre

Terminou e validou, vai para o `main`. Sem exceção.

- **Nunca** deixar PR em draft esperando o dono aprovar, testar ou olhar.
- **Nunca** parar para pedir permissão de publicar. Isso vale inclusive para
  mudanças em login, em sincronização e em qualquer coisa que mexa com dados —
  ele decidiu assim explicitamente. O histórico do Git é a rede de proteção.
- O PR é **passagem, não portão**: o ambiente exige abrir um para a branch
  enviada, então abre, mescla e segue.

Mesclar no `main` publica em produção na hora, pela integração da Cloudflare
com o Git. É esse o objetivo.

### O único freio: teste quebrado não sobe

Antes de mesclar, sempre:

```
npm run build      # tem que sair limpo
npx vitest run     # tem que passar inteiro
```

Isso não é pedir permissão — é não publicar o que já se sabe que está errado.
Se quebrar, conserta e mescla. Nunca desativar ou pular um teste para passar.

### O que não deu para testar, se diz

Vários fluxos exigem a conta do Google conectada e não rodam no ambiente de
desenvolvimento. Nesses casos: entrega, publica e **avisa no fim o que ficou
sem verificação** — em vez de segurar a entrega por causa disso.

### Agrupar, não espalhar

Pedidos relacionados viram uma mudança só. Uma branch por ajuste pequeno gera
uma pilha de branches que só atrapalha.

## Estrutura

- `src/` — React + Vite. Componentes em `src/components/`, lógica e hooks em
  `src/lib/`.
- `worker/` — o Cloudflare Worker. Serve o site estático e hospeda as rotas de
  IA (`/api/esclarecer`, `/api/briefing`, `/api/analyze-note`,
  `/api/search-notes`). A chave do Gemini é
  segredo do Worker e **nunca** chega ao navegador — é por isso que essa parte
  roda no servidor.
- `worker/conector/` — o conector do Claude: servidor MCP remoto em `/mcp`
  (`createMcpHandler` do Agents SDK, sem estado) atrás do `OAuthProvider` da
  Cloudflare, com login pelo Google (mesmo client ID e escopos do app) e só
  para `ALLOWED_EMAIL`. As rotas dele (`/mcp`, `/authorize`, `/token`,
  `/register`, `/conector/callback`, `/.well-known/oauth-*`) são as únicas que
  passam pelo provider; o resto do Worker segue como antes.
  `ferramentas.js` faz o trabalho, `servidor.js` descreve as ferramentas para
  o modelo, `oauth.js` cuida do login e `google.js`, do token do Google.
- **Regra do conector: mesma lógica do app, sem duplicar.** Ele importa as
  funções de `src/lib/`; o acesso ao Google que os dois lados usam fica em
  módulos que recebem o `request` de fora (`googleTarefas.js`,
  `googleAgenda.js`, `driveArquivos.js`). Se algo de `src/lib/` precisar do
  navegador, separe a parte pura em vez de copiar código para o Worker.
- Anotações são uma base de conhecimento: links `[[título]]` e fontes
  (`notasLinks.js`, campo `fontes` em `notasFormato.js`). O link aponta para o
  título, não para o id, e a regra de resolução é uma só para o app e o
  conector — assim como renomear (`renomearLinks`, que leva os links junto) e
  buscar (`notasBusca.js`, por palavras com BM25). A teia (grafo) sai de
  `teia.js`: montar os pontos e linhas e a simulação de forças são lógica
  pura, testada; `TeiaDasNotas.jsx` só desenha e trata os gestos.
- A formatação das notas (títulos, listas, checklist, negrito...) é Markdown
  dentro do próprio `body` — nada de HTML nem campo novo, para o conector, a
  busca e os links continuarem lendo texto. A lógica é pura e testada em
  `notasFormatacao.js` (ler a linha, aplicar estilo, Enter que continua a
  lista, marcar item); `NotaFormatada.jsx` desenha a nota formatada e a barra.
  Lendo, a nota aparece formatada e o círculo da checklist marca com um
  toque; tocar no texto abre a edição do texto cru com a barra de formatação.
  As mudanças da barra entram pelo `execCommand('insertText')` para o
  desfazer do navegador continuar valendo.
- Arquivos dos projetos vão para o Drive visível (`Segundo Cérebro/<projeto>`)
  com o escopo `drive.file` — só o que o app criou. A pasta e os Docs saem de
  `drivePastas.js` (recebe o `request`); o envio com progresso, que só existe
  no navegador, fica em `googleApi.js`. O `drive.file` **não** entra no
  `SCOPES` do login pelo navegador (a renovação silenciosa cairia pedindo
  consentimento); é pedido sob demanda (`pedirAcessoAosArquivos`).
- Projetos é uma **tela** do app, como a Agenda — não uma janela do trilho.
  Agenda e Projetos são *destinos* do trilho (`destino: true` em `tools`,
  marcados com `.is-atual`); o resto são ferramentas que abrem por cima. A
  tela mora no endereço (`?tela=projetos&projeto=id`, `lugar` em `App.jsx`),
  e a tela de Projetos é a casca `ProjetosPainel.jsx` com as partes em
  `src/components/projetos/`. O Início dos projetos sai de
  `continuarDeOndeParei`, `panoramaDosProjetos` (prazos e marcos) e
  `precisaDeVoce` (uma linha por projeto — nunca um bloco por pergunta, que
  repetia o mesmo projeto). O "onde parei" é o campo `ondeParei` da ficha
  (`registrarOndeParei`), o mesmo para o app e para `atualizar_projeto`.
  Tarefa com projeto não entra em Próximas; o que entra é uma linha por
  projeto com o próximo passo dele (`proximosPassos`).
- Projeto: a página é um painel em abas (Início, Tarefas, Anotações,
  Arquivos, Linha do tempo — `linhaDoTempoDoProjeto`). Toda
  etiqueta usada vira ficha (`fichaParaEtiqueta`; o app cria depois de ler o
  Drive, o conector ao etiquetar), e "concluído com pendências" só é
  avisado, nunca corrigido sozinho. Modelos (Caso, POP, Ofício, Reunião de
  rede, Calamidade) moram em `modelosDeProjeto.js`; o que vem mais adiante
  vira marco, não tarefa.
- Arquivos: `Anexos.jsx` serve projeto, tarefa e nota. O que entra é
  validado por lista do que é aceito (`arquivosValidacao.js`, 100 MB).
  Remover manda para a lixeira do Drive (recuperável), nunca apaga. Anexo
  de tarefa mora no texto dela, uma linha `📎 Nome — link`
  (`anexosNoTexto.js`), porque o Google Tasks não tem campo de anexo e o id
  da tarefa pode mudar ao mover. Anexo de nota é o campo `anexos`. O
  conector não recebe binário: anexa link ou cria um Doc com texto.
- Guarda-roupa: peças e looks moram em `guarda-roupa.json` (appDataFolder) e
  as fotos, na pasta visível `Segundo Cérebro/Guarda-roupa` (`drive.file`),
  reduzidas no navegador para 1024px (`imagemReduzida.js`). O app só
  fotografa, mostra e recebe o "Usei este"/"Não gostei"; quem classifica as
  peças e monta o look do dia é o Claude, pelo conector, numa tarefa agendada
  de fora — **nenhuma chamada de IA sai do app para isso**. `ver_peca` é a
  única ferramenta que devolve imagem (conteúdo MCP `image`). A regra de uso
  (somar o uso, gravar a data, não contar duas vezes, desfazer) é uma só
  para o botão e para a ferramenta: `registrarFeedback` em `guardaRoupa.js`.
  As ferramentas ficam em `worker/conector/guardaRoupa.js`. Na tela a
  sugestão se chama **"Roupa do dia"** (a pessoa pediu para não usar "look");
  no código e nos nomes das ferramentas segue `look`, para não quebrar a
  tarefa agendada. O cartão só aparece antes das 8h e o × tira da tela até
  o dia seguinte, só naquele aparelho (`roupaDoDiaNaTela.js`).
- O app e o conector gravam nos mesmos arquivos do Drive: toda gravação é
  ler → mesclar → gravar (`mesclarParaGravar` em `notesMerge.js`), nunca a
  lista local por cima.
- Testes ficam ao lado do que testam (`src/lib/x.test.js`), em vitest. A regra
  na prática: lógica pura tem teste; componente React, não. Os do conector
  rodam contra um Google falso em memória (`worker/teste/googleFalso.js`) e um
  KV em memória, passando pelas funções reais de `src/lib/`.

## Design: Material Design 3 é o ponto de partida

Toda decisão de interface começa perguntando **qual componente do MD3 resolve
isso**, antes de inventar qualquer coisa. Usar o componente errado é o erro mais
caro, porque ele comunica a coisa errada mesmo bem pintado:

- **Abas** (navegar entre itens abertos, estilo navegador) → *primary tabs*:
  rótulo, altura de 48dp, e o **indicador ativo** — uma barra arredondada de 3dp
  colada embaixo da aba ativa, que é o que amarra a aba ao conteúdo. Nunca pílula.
- **Chips** → filtro, entrada e sugestão. Não servem para navegar; foi
  exatamente esse engano que fez a barra de abas parecer estranha.
- **Botões** → FAB para a ação principal da tela, *filled* para confirmar,
  *text* para a saída secundária.
- **Superfícies** → o conteúdo longo pede largura de verdade (*side sheet* larga
  ou diálogo de tela cheia), não o painel estreito de uma ferramenta rápida.
- **Estados** → hover, foco e pressionado existem no MD3 e não são enfeite; é
  por eles que se sabe que algo é clicável.
- **Contraste** → texto passa de 4,5:1 sobre a superfície em que está, nos dois
  temas, e se **mede** (amostrar a captura ou o estilo calculado), não se
  estima de olho: o texto apagado do escuro estava em 3,2:1 e o do claro em
  1,7:1 sem que ninguém notasse. Não empilhar `opacity` sobre texto de cor já
  apagada — a soma foi o que derrubou os vãos livres a 2,6:1.
- **Cartão clicável** → o título é o `<button>` de verdade (`.titulo-botao`) e
  o cartão leva `.clicavel` para o hover e o pressionado. Nunca `role="button"`
  em contêiner que guarda outros botões: filhos de um botão não são expostos
  aos leitores de tela.
- **Alerta × informação** → o âmbar é de quem pede atenção (choque de horário,
  "Agora"). "Próximo" e o resto são neutros; duas barras âmbar empilhadas
  viram uma só aos olhos.

Os papéis de cor e as formas já estão em `src/index.css` como tokens. Usar os
tokens, nunca valores soltos.

## Convenções

- **Tudo em português**: nomes, comentários, mensagens de commit, texto de tela.
- **Comentário explica o porquê**, não o quê. O valor está em registrar a
  decisão e o problema real que ela resolveu — o código já diz o que faz.
- Reaproveitar os tokens de design que já existem em `src/index.css`
  (`--surface-2`, `--accent`, `--border`, `--shape-sm`...) em vez de inventar
  valores novos.
- Resposta de IA nunca é confiável: cada campo é validado no Worker antes de
  virar ação. Ver `normalizeAgent` em `worker/index.js`.
