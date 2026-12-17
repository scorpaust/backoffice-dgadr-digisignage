# Backoffice DGADR – Digital Signage

Aplicação web de administração para gerir o conteúdo exibido nos ecrãs de sinalética digital da DGADR. Permite gerir funcionários, notícias de rodapé, imagens e newsletters, com sincronização em tempo real via Firebase.

---

## Requisitos

- Node.js 18+
- npm 9+
- Conta Firebase com acesso ao projeto `dgadr-digisignage-app`

## Instalação e arranque

```bash
npm install
npx expo start
```

Para correr apenas na web:

```bash
npx expo start --web
```

---

## Funcionalidades

### Autenticação
- Login com email e palavra-passe institucionais (Firebase Auth)
- Sessão persistente via AsyncStorage — não é necessário fazer login a cada visita
- Logout manual disponível no painel

### Gestão de Funcionários
- Criar, editar e eliminar registos de funcionários
- Campos: nome, ano de início, data de início, data de fim (opcional), departamento
- Listagem agrupada por departamento, ordenada alfabeticamente
- Validação de campos obrigatórios no formulário

### Notícias de Rodapé
- Adicionar, editar e eliminar notícias curtas (máx. 180 caracteres)
- Contador de caracteres com aviso a partir dos 160
- Ordenação automática por data de criação (mais recente primeiro)

### Gestão de Imagens

#### Galeria
- Upload de imagens JPG/PNG (máx. 5 MB) via drag-and-drop ou seleção de ficheiro
- Eliminação de imagens com confirmação
- Imagens guardadas em `/photos/` no Firebase Storage

#### Destaques da Biblioteca
- Upload de imagens de capa para a biblioteca Koha (`/destaques_biblio/`)
- Cada imagem pode ter um link associado no formato:
  `https://biblioteca.dgadr.pt/cgi-bin/koha/opac-detail.pl?biblionumber=XXXXX`
  — o link é automaticamente truncado ao `biblionumber` ao gravar, descartando quaisquer parâmetros adicionais
- Imagens com link duplicado (capas substituídas por uma mais recente) são assinaladas visualmente com um overlay vermelho para facilitar a sua remoção

#### Newsletters
- Criação de newsletters com nome, nome de exibição e cor
- Gestão de números por newsletter: título, descrição, data de publicação, URL e imagem de capa
- Upload de imagem de capa por número, guardada em `newsletters/{nome}/`
- Ordenação por data de publicação (mais recente primeiro)

### Vídeos do Totem
- Adicionar, editar, substituir, ativar/desativar, pré-visualizar e apagar os vídeos do wait screen
- Cada vídeo tem data de início e de fim, com o último dia incluído, na hora de Lisboa. Para um só dia, usa-se a mesma data
- Os botões para cima e para baixo definem a ordem de passagem dos vídeos que coincidem na mesma data
- O ficheiro é verificado no browser antes do upload. O que excede os limites é recusado; o que está só fora do recomendado gera um aviso

| | Recomendado | Limite |
|---|---|---|
| Ficheiro | `.mp4` com "Fast Start" | `.mp4` não fragmentado |
| Codec de vídeo | H.264 High, 8 bits, 4:2:0 | H.264, 8 bits, 4:2:0 (recusa HEVC, AV1 e ProRes) |
| Resolução | 1080×1920 | 1080×1920, sem rotação aplicada |
| Fotogramas | 30 fps | 24 a 30 fps |
| Bitrate | 6 a 8 Mbps | 12 Mbps |
| Duração | 8 a 30 s | 60 s |
| Tamanho | até 30 MB | 100 MB |
| Áudio | AAC ou nenhum | sem limite (o totem reproduz sem som) |
| Cor | SDR (BT.709) | recusa HDR |

Ao exportar o vídeo, ativar "Fast Start" (ou "Otimizar para web"): não é obrigatório, mas ajuda na leitura pela internet.

---

## Estrutura do projeto

```
app/
├── _layout.tsx          — layout raiz com autenticação e tema
├── global.css           — estilos globais web
└── (tabs)/
    └── index.tsx        — entrada principal (Login ou Backoffice)

screens/
├── login.tsx            — ecrã de autenticação
└── backoffice.tsx       — painel principal

components/
├── ImageManager.tsx     — gestor de imagens (3 tabs)
├── ImageCard.tsx        — card de imagem com overlay de capa antiga
├── ImageUploadZone.tsx  — zona de drag-and-drop
├── NewsletterManager.tsx
├── WaitScreenVideoManager.tsx — vídeos do wait screen do totem
├── EmployeeEditSimple.tsx
└── ScreenScrollContainer.tsx

hooks/
├── useEmployees.ts
├── useNews.ts
├── useImages.ts
├── useNewsletters.ts
└── useWaitScreenVideos.ts

utils/
├── mp4.ts               — leitura das características de um MP4
└── waitScreenVideo.ts   — regras de formato, datas e ordem dos vídeos

context/
└── AuthContext.tsx      — estado global de autenticação

constants/
├── Types.ts             — interfaces TypeScript
└── theme.ts             — paleta de cores, espaçamentos, sombras
```

---

## Firebase

| Serviço | Utilização |
|---|---|
| Authentication | Login email/palavra-passe |
| Realtime Database | Funcionários, notícias, newsletters, vídeos do totem |
| Cloud Storage | Imagens da galeria, destaques, capas de newsletters, vídeos do totem |

**Paths da base de dados:**
- `/employees` — registos de funcionários
- `/news` — notícias de rodapé
- `/newsletters/{id}/issues/{id}` — newsletters e números
- `/wait_screen/{id}` — vídeos do wait screen

**Paths do storage:**
- `/photos/` — galeria geral
- `/destaques_biblio/` — capas da biblioteca
- `/newsletters/{nome}/` — capas de newsletters
- `/wait_screen/` — vídeos do wait screen

### Contrato com o totem: `/wait_screen/{id}`

```json
{
  "title": "Feliz Natal 2026",
  "storagePath": "wait_screen/<id do ficheiro>.mp4",
  "startDate": "2026-12-15",
  "endDate": "2026-12-26",
  "order": 1,
  "active": true,
  "sizeBytes": 6742068,
  "durationMs": 8384,
  "createdAt": 1797465600000,
  "updatedAt": 1797465600000
}
```

- **Que vídeos passam num dia:** os que têm `active` verdadeiro e `startDate` ≤ dia ≤ `endDate`, com o dia em AAAA-MM-DD na hora de Lisboa.
- **Por que ordem:** `order`, depois `createdAt`, depois o identificador. `order` é global e pode ter falhas na numeração.
- **Quando descarregar de novo:** quando `storagePath` muda. Substituir um vídeo gera sempre um caminho novo e apaga o ficheiro antigo.
- `createdAt` e `updatedAt` estão em milissegundos desde 1970.

---

## Stack técnica

| | |
|---|---|
| Framework | Expo ~51 / React Native 0.74 |
| Web | React Native Web ~0.19 |
| Routing | Expo Router ~3.5 |
| Backend | Firebase 10 (Auth + RTDB + Storage) |
| Linguagem | TypeScript ~5.3 |
| Ícones | Expo Vector Icons (Ionicons) |
