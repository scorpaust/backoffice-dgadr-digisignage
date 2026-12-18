# Tasks

## 1. Preparação

- [x] 1.1 Confirmar com quem administra o Firebase que utilizadores autenticados podem ler e escrever em `/wait_screen` (Realtime Database) e `wait_screen/` (Storage), com `video/mp4` até 100 MB, e que o totem pode ler ambos; verificar com uma cópia das regras em vigor ou um upload de teste autorizado
- [x] 1.2 Instalar `mp4box` com a versão exata `2.6.0`, encaminhá-lo em `metro.config.js`, converter os seus blocos `static {}` em `babel.config.js` e criar `types/mp4box.d.ts`; verificar que um `require("mp4box")` passa em `npx expo export --platform web` e que `npx tsc --noEmit --ignoreDeprecations 5.0` não acrescenta erros ao de `screens/backoffice.tsx`

## 2. Regras e leitura do ficheiro

- [x] 2.1 Adicionar `WaitScreenVideo` a `constants/Types.ts` com os campos da spec; verificar com o `tsc` da tarefa 1.2
- [x] 2.2 Criar em `utils/waitScreenVideo.ts` os limites e `validateVideo`, com erros e avisos em português; verificar com testes em `utils/__tests__/waitScreenVideo-test.ts` que cubram cada limite, 23,976 e 29,97 fps, vários erros em simultâneo e cada aviso
- [x] 2.3 Acrescentar as funções de hoje em Lisboa, validação de datas, estado, sequência de um dia e reordenação; verificar com testes para um só dia, último dia às 23:59, mudança de dia no verão e no inverno, data inexistente, desempates, extremos da lista e vídeos terminados
- [x] 2.4 Criar `readMp4Metadata` em `utils/mp4.ts`, sem ler os dados de vídeo; verificar com testes sobre ficheiros pequenos gerados por ffmpeg em `utils/__tests__/fixtures/`: H.264 com e sem Fast Start, HEVC, AV1, ProRes, 10 bits, 4:4:4, HLG com `colr`, rodado, fragmentado, truncado e lixo

## 3. Dados no Firebase

- [x] 3.1 Criar `hooks/useWaitScreenVideos.ts` com leitura em tempo real, estado de erro e exclusão de registos incompletos; verificar com testes com o Firebase simulado
- [x] 3.2 Implementar adicionar, com progresso, cancelamento e limpeza do ficheiro se o registo falhar; verificar com testes de sucesso, cancelamento, falha no upload e falha no registo
- [x] 3.3 Implementar editar, substituir, ativar/desativar e apagar pela sequência do design; verificar com testes que a substituição muda o `storagePath`, que uma falha preserva o ficheiro antigo e que a falha ao apagar um ficheiro gera aviso
- [x] 3.4 Implementar a reordenação com `runTransaction`; verificar com testes que só os registos alterados recebem novo `order` e `updatedAt` e que um vídeo apagado noutra sessão não é recriado
- [x] 3.5 Documentar no `README.md` os caminhos `/wait_screen` e `wait_screen/`, os campos do registo e a regra de seleção e ordenação para o totem; verificar que coincidem com a spec e com o tipo

## 4. Interface

- [x] 4.1 Criar `components/WaitScreenVideoManager.tsx` com a lista, estados, vídeos terminados à parte, sequência de hoje e mensagens de carregamento, erro e lista vazia; verificar com testes de renderização desses casos
- [x] 4.2 Adicionar o modal de criação e edição, com os textos de orientação, escolha do ficheiro, validação imediata, resumo do ficheiro, erros, avisos, progresso e cancelamento; verificar com testes que um ficheiro inválido ou um campo em falta impede a gravação e que um aviso não a impede
- [x] 4.3 Adicionar mover para cima/baixo, ativar/desativar, apagar com confirmação e pré-visualização sem som carregada a pedido, com etiquetas acessíveis nos botões; verificar com testes os extremos da lista e o cancelamento da confirmação
- [x] 4.4 Registar a secção "Vídeos do Totem" em `screens/backoffice.tsx`, nos ramos web e nativo; verificar no browser que abre em ecrã largo e estreito e que as outras secções continuam a abrir
- [x] 4.5 Descrever a secção no `README.md`, com a tabela de formatos, os limites e a recomendação de Fast Start; verificar que os valores coincidem com as constantes do código

## 5. Verificação integrada

- [x] 5.1 Executar `npx jest --ci`, `npx tsc --noEmit --ignoreDeprecations 5.0` e `npx expo export --platform web`; verificar que não há falhas além das de partida descritas em design.md
- [x] 5.2 Com autorização para escrever no Firebase usado pelo totem, e com datas passadas ou vídeos inativos para nada ser exibido, percorrer no browser: adicionar, recusar um HEVC gravado num telemóvel Android, editar, substituir, reordenar em duas sessões, pré-visualizar e apagar; verificar na consola os registos e ficheiros e que nada de teste fica para trás
