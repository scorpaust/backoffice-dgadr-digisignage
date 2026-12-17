# Design

## Context

Motivação em proposal.md; comportamento em `specs/wait-screen-videos/spec.md`. O que condiciona a solução:

- A app é Expo 51 / React Native Web, exportada como site estático. Não tem servidor, por isso a validação tem de correr no browser.
- As secções são escolhidas em `screens/backoffice.tsx`, com um ternário repetido para web e nativo. `EventsManager` + `useEvents` são o padrão mais próximo: `onValue` na Realtime Database, modal, `onFeedback` e `niceAlert`.
- `useImages` usa `uploadBytes`, sem progresso, e lista a pasta inteira. Não serve para ficheiros de 100 MB.
- `EntityBase` usa datas ISO em texto, e `EventsManager` calcula "hoje" em UTC. O formato pedido para os vídeos usa milissegundos e a hora de Lisboa.
- As regras de segurança do Firebase não estão no repositório. O código do totem também não.
- Estado de partida das verificações: `npx jest --ci` falha só em `app/test.tsx` (ficheiro sem testes). `npx tsc --noEmit` para num valor inválido de `ignoreDeprecations`; com `--ignoreDeprecations 5.0` há um único erro, em `screens/backoffice.tsx` (`position: "fixed"`).

## Goals / Non-Goals

**Goals:**
- Analisar ficheiros de 100 MB sem os ler por inteiro para memória.
- Nunca deixar um registo a apontar para um ficheiro que não existe.
- Manter as regras (validação, datas, ordem) em funções puras e testáveis.

**Non-Goals:**
- Validação no servidor. Quem tiver credenciais e escrever diretamente no Firebase contorna estas regras.
- Escolher e carregar ficheiros nas versões iOS/Android. Tal como nos eventos, o upload é só web.
- Corrigir o "hoje" em UTC dos eventos ou os erros de partida do jest e do tsc.

## Decisions

### 1. Analisar o ficheiro com `mp4box` 2.6.0

Foi testado com ficheiros gerados por ffmpeg e dá o necessário:

| Regra | Origem |
|---|---|
| Codec | `info.tracks[].codec`: aceitar `avc1.*` e `avc3.*`; HEVC surge como `hev1`/`hvc1`, ProRes como `apch` |
| 8 bits 4:2:0 | `avcC.AVCProfileIndication` em 66, 77 ou 100. Em High, confirmar em `avcC.ext` o croma (`ext[0] & 3 === 1`) e os bits (`ext[1] & 7 === 0`). High 10 dá 110 e 4:4:4 dá 244 |
| Resolução | `track.video.width/height` |
| Rotação | `tkhd.matrix` diferente de `[65536,0,0,0,65536,…]` |
| Fotogramas | `nb_samples / (duration / timescale)` |
| Bitrate | `track.bitrate` da faixa de vídeo |
| Fast Start | posição do `moov` antes do `mdat`, ao percorrer as caixas de topo |
| Fragmentado | `info.isFragmented` (nestes a duração vem a 0) |
| HDR | caixa `colr` do tipo `nclx`: transferência 16 (PQ) ou 18 (HLG), ou primárias 9 (BT.2020) |

O ProRes não aparece em `info.videoTracks`, por isso o codec tem de ser procurado em todas as faixas para dar uma mensagem útil.

As caixas de topo são percorridas em código próprio, lendo só os cabeçalhos com `File.slice`, e o `mp4box` recebe apenas o `ftyp` e o `moov`. A leitura incremental do `mp4box` foi testada e abandonada: fica parada quando há uma caixa `free` grande e recusaria vídeos válidos. Uma caixa que ultrapasse o fim do ficheiro (ficheiro truncado) ou a falta do `moov` é uma recusa.

*Alternativas:* ffprobe num servidor seria mais completo, mas obriga a criar e manter um backend. O elemento `<video>` não diz o codec. Um leitor de MP4 próprio evitaria a dependência, mas seria mais código sensível para manter.

### 2. Integrar o `mp4box` no Metro e no TypeScript

O `main` do pacote 2.6.0 aponta para `dist/mp4box.all.js`, que não existe. O Metro 0.80 deste projeto ignora `exports` e falha a resolução; o TypeScript, com `moduleResolution: node`, também não encontra os tipos. Assim:

- `metro.config.js`: `resolver.resolveRequest` que devolve `require.resolve("mp4box")` só para `mp4box` e delega tudo o resto. O Node lê `exports` e chega a `dist/mp4box.all.cjs`.
- `babel.config.js`: `@babel/plugin-transform-class-static-block` aplicado só ao `mp4box`, porque o preset do Expo 51 não converte os blocos `static {}` que ele usa.
- `types/mp4box.d.ts`: declaração mínima do que é usado.
- Versão fixada em `2.6.0`, sem `^`, porque o encaminhamento depende da estrutura do pacote.
- `require("mp4box")` dentro da função de leitura, para só ser executado quando é escolhido um ficheiro. `import()` separaria também o código num ficheiro próprio, mas obrigaria a mudar o tratamento de módulos no Babel e no `tsconfig` por causa do Jest e do TypeScript; numa ferramenta interna, o peso extra no pacote é aceitável.

O Jest respeita `exports` e não precisa de ajuste.

*Alternativa:* ativar `unstable_enablePackageExports` mudaria a resolução de todos os pacotes, incluindo o Firebase.

### 3. Separar leitura de regras

- `utils/mp4.ts`: `readMp4Metadata(file)` devolve um objeto simples com os valores da tabela.
- `utils/waitScreenVideo.ts`: constantes dos limites, `validateVideo(metadata)` → `{ errors, warnings }`, e as funções de datas, estado, sequência e ordem.

Tolerâncias: 0,1 fps, para aceitar 23,976 e 29,97; 0,1 s na duração, para arredondamentos do contentor. MB são 1024×1024 bytes, como no resto da app.

### 4. Gravar só depois do upload

O upload começa ao gravar, e não ao escolher o ficheiro, para não deixar ficheiros órfãos quando o formulário é abandonado.

- **Adicionar:** gerar a chave com `push`, carregar para `wait_screen/<chave>.mp4` com `uploadBytesResumable` e `contentType: "video/mp4"`, e só então criar o registo. Se o registo falhar, apagar o ficheiro carregado.
- **Substituir:** gerar uma chave nova só para o ficheiro, carregar, atualizar o registo e, no fim, apagar o ficheiro antigo. Se a atualização falhar, apagar o novo.
- **Apagar:** primeiro o registo, depois o ficheiro. O totem nunca vê um registo sem ficheiro.

Uma falha ao apagar um ficheiro não anula a operação; o utilizador recebe um aviso. `createdAt` e `updatedAt` usam `serverTimestamp()`, para não depender do relógio do computador.

### 5. Uma ordem global

`order` é único para todos os vídeos, e não por data. Como cada dia é um subconjunto da lista, uma ordem global define a sequência de qualquer dia. Uma ordem por data permitiria sequências diferentes em dias diferentes, mas não cabe no campo `order` pedido.

A reordenação usa `runTransaction` em `/wait_screen`: move o vídeo entre os não terminados e renumera de 1 a n, com os terminados a seguir. Só altera `order` e `updatedAt` dos registos que mudam de posição. A transação evita que um vídeo apagado noutra sessão reapareça como registo incompleto, o que uma atualização por caminhos permitiria. Dois vídeos adicionados em simultâneo podem ficar com o mesmo `order`; o desempate é por `createdAt` e identificador, e a reordenação seguinte corrige os números.

A interface usa botões para cima e para baixo: não exige dependências e funciona com teclado.

### 6. Datas como texto

As datas AAAA-MM-DD comparam-se como texto. "Hoje" vem de `Intl.DateTimeFormat` com `timeZone: "Europe/Lisbon"`, e é recalculado a cada minuto para a página acompanhar a mudança de dia. Validar também que a data existe (2026-02-30 é recusada).

### 7. Tipo e componentes próprios

`WaitScreenVideo` não estende `EntityBase`, porque as datas de registo são números. Novos ficheiros: `hooks/useWaitScreenVideos.ts` e `components/WaitScreenVideoManager.tsx`. O hook ignora registos incompletos. Os erros de validação aparecem dentro do modal, junto ao ficheiro, porque podem ser vários.

## Risks / Trade-offs

- [As regras do Firebase podem recusar os novos caminhos, vídeos ou ficheiros de 100 MB] → Confirmar na consola antes de publicar; é a primeira tarefa.
- [O totem ainda não lê `/wait_screen`] → Os requisitos de dados da spec são o contrato a entregar a quem mantém o totem. Até lá, a secção não tem efeito no ecrã.
- [HDR declarado só dentro do fluxo H.264, sem caixa `colr`, não é detetado] → Pouco provável: o HDR habitual vem em HEVC ou a 10 bits, e ambos são recusados.
- [Apagar o ficheiro antigo numa substituição pode interromper um totem que o esteja a descarregar] → O totem recebe o novo `storagePath` e descarrega esse ficheiro.
- [Fechar a página entre o upload e o registo deixa um ficheiro órfão] → Ocupa espaço, mas não aparece no totem.
- [O encaminhamento do `mp4box` pode deixar de funcionar numa atualização] → Versão fixa, e a exportação web falha de forma visível.

## Migration Plan

1. Confirmar as regras do Firebase para os dois caminhos.
2. Publicar o backoffice. É uma adição, sem alterar dados existentes.
3. Carregar os dois vídeos atuais pela nova secção, de preferência já com Fast Start.
4. Publicar a versão do totem que lê `/wait_screen`.

Para reverter, publicar a versão anterior do backoffice. Os dados em `/wait_screen` não afetam as outras secções.
