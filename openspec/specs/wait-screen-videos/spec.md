# wait-screen-videos Specification

## Purpose

Permitir que os utilizadores do backoffice decidam que vídeos passam no wait screen do totem, em que datas e por que ordem, garantindo que só são publicados ficheiros que o totem consegue reproduzir.

## Requirements

### Requirement: Secção de vídeos do totem
O backoffice MUST disponibilizar aos utilizadores autenticados uma secção "Vídeos do Totem" que lista os vídeos registados com título, intervalo de datas, duração, tamanho e estado. A lista MUST refletir alterações feitas noutras sessões sem recarregar a página.

#### Scenario: Abrir a secção
- **WHEN** o utilizador autenticado escolhe "Vídeos do Totem" no painel
- **THEN** vê os vídeos registados e a opção de adicionar um novo

#### Scenario: Sem vídeos
- **WHEN** não existe nenhum vídeo registado
- **THEN** a secção indica que ainda não existem vídeos

#### Scenario: Falha na leitura
- **WHEN** não é possível ler os vídeos
- **THEN** a secção mostra uma mensagem de erro em vez da mensagem de lista vazia

### Requirement: Adicionar vídeo
O sistema MUST permitir adicionar um vídeo com título, ficheiro, data de início e data de fim, todos obrigatórios. Um vídeo novo MUST ficar ativo por omissão e em último lugar na ordem. O registo MUST ser criado só depois de o ficheiro estar totalmente carregado.

#### Scenario: Vídeo adicionado
- **WHEN** o utilizador grava um formulário completo com um ficheiro válido
- **THEN** o ficheiro é carregado, o registo é criado e o vídeo aparece no fim da sequência

#### Scenario: Campo em falta
- **WHEN** o utilizador tenta gravar sem título, ficheiro, data de início ou data de fim
- **THEN** nada é carregado e é indicado o campo em falta

#### Scenario: Falha no upload
- **WHEN** o upload falha ou é cancelado
- **THEN** não é criado nenhum registo e os dados do formulário mantêm-se para nova tentativa

### Requirement: Progresso do upload
Durante o upload, o sistema MUST mostrar a percentagem concluída, permitir cancelar e impedir uma segunda gravação do mesmo formulário.

#### Scenario: Upload em curso
- **WHEN** um vídeo está a ser carregado
- **THEN** o formulário mostra a percentagem, a opção de cancelar e o botão de gravar desativado

### Requirement: Orientações de formato no formulário
O formulário MUST mostrar o texto: "Vídeo MP4 (H.264), vertical 1080×1920, 30 fps, até 60 segundos e 100 MB. O totem reproduz sem som: a mensagem deve perceber-se só pela imagem." MUST também recomendar a exportação com "Fast Start" (ou "Otimizar para web").

#### Scenario: Consultar as orientações
- **WHEN** o utilizador abre o formulário de um vídeo
- **THEN** vê as orientações de formato antes de escolher o ficheiro

### Requirement: Validação do formato de vídeo
O sistema MUST validar o conteúdo do ficheiro antes do upload, sem se basear apenas na extensão. MUST aceitar só ficheiros `.mp4` não fragmentados, com uma única faixa de vídeo H.264 de 8 bits 4:2:0. MUST recusar ficheiros que não consiga analisar.

#### Scenario: HEVC com extensão mp4
- **WHEN** o utilizador escolhe um `.mp4` de telemóvel codificado em HEVC
- **THEN** o ficheiro é recusado antes do upload, com uma mensagem que indica o codec encontrado e pede H.264

#### Scenario: AV1 ou ProRes
- **WHEN** o ficheiro contém vídeo AV1 ou ProRes
- **THEN** o ficheiro é recusado com a indicação do codec encontrado

#### Scenario: H.264 de 10 bits ou 4:4:4
- **WHEN** o vídeo é H.264 mas tem mais de 8 bits ou uma amostragem diferente de 4:2:0
- **THEN** o ficheiro é recusado com a indicação do motivo

#### Scenario: Ficheiro corrompido ou incompleto
- **WHEN** não é possível ler a informação do vídeo
- **THEN** o ficheiro é recusado com a indicação de que não foi possível analisá-lo

### Requirement: Limites do vídeo
O sistema MUST recusar vídeos que não tenham exatamente 1080×1920 sem rotação aplicada, que estejam fora de 24 a 30 fps, ou que excedam 12 Mbps, 60 segundos ou 100 MB. MUST aceitar 23,976 e 29,97 fps. Quando houver vários problemas, MUST indicá-los todos, com o valor encontrado e o permitido.

#### Scenario: Vídeo nos limites
- **WHEN** o vídeo tem 1080×1920, 30 fps, 60 segundos, 12 Mbps e 100 MB ou menos
- **THEN** o ficheiro é aceite

#### Scenario: Vídeo horizontal
- **WHEN** o vídeo tem 1920×1080
- **THEN** o ficheiro é recusado com a indicação da resolução encontrada e da exigida

#### Scenario: Vídeo vertical só por rotação
- **WHEN** o ficheiro depende de uma indicação de rotação para aparecer na vertical
- **THEN** o ficheiro é recusado com o pedido de o exportar já na vertical

#### Scenario: Vários limites excedidos
- **WHEN** o vídeo tem 60 fps e 90 segundos
- **THEN** são apresentados os dois problemas em simultâneo

### Requirement: Recusa de HDR
O sistema MUST recusar vídeos cuja informação de cor declare HDR (PQ ou HLG) ou primárias BT.2020. Um vídeo sem informação de cor no ficheiro MUST ser tratado como SDR.

#### Scenario: Vídeo HDR
- **WHEN** o ficheiro declara uma curva de transferência HLG ou PQ
- **THEN** o ficheiro é recusado com a indicação de que tem de ser SDR (BT.709)

### Requirement: Avisos fora do recomendado
O sistema MUST avisar, sem impedir a gravação, quando um vídeo aceite não tem Fast Start, dura menos de 8 ou mais de 30 segundos, excede 30 MB, tem um bitrate fora de 6 a 8 Mbps ou tem áudio que não é AAC.

#### Scenario: Sem Fast Start
- **WHEN** o vídeo cumpre todos os limites mas não tem Fast Start
- **THEN** é mostrado um aviso e o utilizador pode gravar

#### Scenario: Sem áudio
- **WHEN** o vídeo não tem faixa de áudio
- **THEN** não é mostrado nenhum aviso sobre áudio

### Requirement: Intervalo de datas
Cada vídeo MUST ter data de início e de fim no formato AAAA-MM-DD, com ambos os dias incluídos, interpretadas na hora de Lisboa. A data de fim MUST ser igual ou posterior à de início.

#### Scenario: Um único dia
- **WHEN** o utilizador indica 2026-12-25 como início e fim
- **THEN** o vídeo é aceite e faz parte da sequência apenas nesse dia

#### Scenario: Último dia incluído
- **WHEN** um vídeo ativo termina em 2026-12-26 e são 23:59 desse dia em Lisboa
- **THEN** o vídeo ainda aparece como estando em exibição

#### Scenario: Datas invertidas
- **WHEN** a data de fim é anterior à de início
- **THEN** a gravação é impedida com a indicação do erro

### Requirement: Estado do vídeo
A lista MUST mostrar cada vídeo como "Terminado" se a data de fim já passou; caso contrário, "Inativo" se estiver desativado, "Agendado" se ainda não começou ou "Em exibição" nos restantes casos. Os vídeos terminados MUST aparecer separados dos restantes.

#### Scenario: Vídeo futuro
- **WHEN** um vídeo ativo começa amanhã
- **THEN** aparece como "Agendado"

#### Scenario: Vídeo terminado
- **WHEN** a data de fim de um vídeo foi ontem
- **THEN** aparece como "Terminado", separado dos restantes

### Requirement: Ativar e desativar
O sistema MUST permitir ativar e desativar um vídeo sem o apagar nem alterar as suas datas ou a sua ordem.

#### Scenario: Desativar
- **WHEN** o utilizador desativa um vídeo em exibição
- **THEN** o vídeo deixa de fazer parte da sequência de hoje e mantém os restantes dados

### Requirement: Ordem de passagem
O sistema MUST permitir mover para cima ou para baixo os vídeos não terminados numa única ordem global. Vídeos que coincidem na mesma data passam em sequência por essa ordem. A nova ordem MUST ser gravada de uma só vez.

#### Scenario: Trocar a ordem
- **WHEN** existem os vídeos A e B, por esta ordem, e o utilizador move B para cima
- **THEN** a ordem passa a ser B, A em todas as sessões

#### Scenario: Extremos da lista
- **WHEN** um vídeo é o primeiro da lista
- **THEN** a opção de mover para cima está desativada

#### Scenario: Falha ao gravar a ordem
- **WHEN** não é possível gravar a nova ordem
- **THEN** mantém-se toda a ordem anterior e é mostrado um erro

### Requirement: Sequência de hoje
A secção MUST mostrar, pela ordem de passagem, os vídeos ativos cujo intervalo inclui o dia de hoje em Lisboa.

#### Scenario: Vários vídeos hoje
- **WHEN** três vídeos ativos incluem o dia de hoje
- **THEN** a sequência de hoje mostra os três pela ordem definida

#### Scenario: Nenhum vídeo hoje
- **WHEN** nenhum vídeo ativo inclui o dia de hoje
- **THEN** a secção indica que não há vídeos para hoje

### Requirement: Editar e substituir vídeo
O sistema MUST permitir editar título e datas sem voltar a carregar o ficheiro, e substituir o ficheiro por outro que passe a mesma validação. Uma substituição MUST usar um `storagePath` novo e manter o identificador, a ordem e o estado do registo.

#### Scenario: Editar só as datas
- **WHEN** o utilizador altera as datas e grava
- **THEN** as datas são atualizadas e o `storagePath` não muda

#### Scenario: Substituir o ficheiro
- **WHEN** o utilizador grava um vídeo existente com um ficheiro novo válido
- **THEN** o registo passa a ter o novo `storagePath`, `sizeBytes` e `durationMs`, e o ficheiro antigo é apagado

#### Scenario: Falha na substituição
- **WHEN** o upload do novo ficheiro ou a atualização do registo falha
- **THEN** o registo continua a apontar para o ficheiro antigo, que permanece disponível

### Requirement: Apagar vídeo
O sistema MUST pedir confirmação antes de apagar um vídeo e, depois de confirmada, MUST remover o registo e o ficheiro.

#### Scenario: Confirmar
- **WHEN** o utilizador confirma que quer apagar o vídeo
- **THEN** o registo e o ficheiro são removidos

#### Scenario: Cancelar
- **WHEN** o utilizador cancela a confirmação
- **THEN** nada é alterado

#### Scenario: Ficheiro não removido
- **WHEN** o registo é removido mas o ficheiro não pode ser apagado
- **THEN** o vídeo deixa de ser publicado e o utilizador é avisado de que o ficheiro ficou por apagar

### Requirement: Pré-visualização
O sistema MUST permitir ver um vídeo registado no backoffice, sem som, e carregar o ficheiro só quando o utilizador o pede.

#### Scenario: Ver um vídeo
- **WHEN** o utilizador escolhe pré-visualizar um vídeo
- **THEN** o vídeo é reproduzido sem som

### Requirement: Dados publicados para o totem
Cada vídeo MUST ser publicado em `/wait_screen/<id>` na Realtime Database com `title`, `storagePath`, `startDate`, `endDate`, `order` (inteiro a partir de 1), `active`, `sizeBytes`, `durationMs`, `createdAt` e `updatedAt` (milissegundos desde 1970). `storagePath` MUST ter a forma `wait_screen/<id do ficheiro>.mp4`, e o ficheiro MUST ser servido como `video/mp4`.

#### Scenario: Registo completo
- **WHEN** um vídeo é adicionado
- **THEN** o registo contém todos os campos indicados e `storagePath` aponta para um ficheiro existente

#### Scenario: Selecionar a sequência de um dia
- **WHEN** um consumidor filtra os registos com `active` verdadeiro e `startDate` ≤ dia ≤ `endDate`, ordenados por `order`, `createdAt` e identificador
- **THEN** obtém a mesma sequência que o backoffice mostra para esse dia

#### Scenario: Atualização
- **WHEN** um vídeo é editado, substituído, ativado, desativado ou muda de posição
- **THEN** `updatedAt` desse registo é atualizado e `createdAt` mantém-se
