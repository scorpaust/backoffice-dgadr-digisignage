# Proposal

## Why

O totem mostra vídeos no wait screen, mas o backoffice não tem forma de os gerir: não é possível carregar um vídeo, dizer em que datas aparece nem definir a sequência. Além disso, um `.mp4` pode conter formatos que o totem não abre (por exemplo, HEVC gravado num telemóvel), por isso o ficheiro tem de ser verificado antes de ser publicado.

## What Changes

- Nova secção **Vídeos do Totem** no painel, ao lado de Trabalhadores, Notícias, Eventos e Imagens.
- Criar, editar, substituir, ativar/desativar, pré-visualizar e apagar vídeos do wait screen.
- Intervalo de datas obrigatório por vídeo, com o último dia incluído, na hora de Lisboa. Para um só dia, usa-se a mesma data no início e no fim.
- Ordem de passagem definida pelo utilizador, com indicação da sequência que passa hoje.
- Validação do conteúdo do ficheiro antes do upload: H.264 8 bits 4:2:0, 1080×1920, 24 a 30 fps, até 12 Mbps, 60 s e 100 MB, sem HDR. O que for aceite mas estiver fora do recomendado gera um aviso que não impede a gravação.
- Ficheiros no Firebase Storage em `wait_screen/` e registos na Realtime Database em `/wait_screen`, com um formato que o totem pode consumir.

Fora do âmbito: alterações à aplicação do totem, conversão de vídeo e migração automática dos dois vídeos atuais.

## Capabilities

### New Capabilities
- `wait-screen-videos`: gestão dos vídeos do wait screen do totem, incluindo validação do ficheiro, calendarização, ordem de passagem e dados publicados para o totem.

### Modified Capabilities

Nenhuma.

## Impact

- **Código**: `screens/backoffice.tsx` (nova secção), `constants/Types.ts`, e novos componente, hook e utilitários. A secção de eventos e a de imagens não mudam.
- **Dependências**: nova dependência `mp4box` (BSD-3-Clause), com ajustes em `metro.config.js` e `babel.config.js` para ser incluída na build.
- **Firebase**: novos caminhos `wait_screen/` (Storage) e `/wait_screen` (Realtime Database). As regras de segurança não estão neste repositório e têm de permitir estes caminhos.
- **Totem**: só mostra estes vídeos depois de passar a ler `/wait_screen`. Essa alteração é feita na aplicação do totem.
- **Documentação**: `README.md`.
