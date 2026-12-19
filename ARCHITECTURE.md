# Arquitetura — CifraMaster

Aplicativo Android híbrido construído com **Capacitor** (`@capacitor/core` / `@capacitor/android` `^9.2.0`) e interface web vanilla (HTML, CSS e JavaScript sem bundler), servida diretamente da pasta `www/`.

---

## 1. Visão Geral do Projeto

```text
cifras-android/
├── android/                   # Projeto nativo Android gerado pelo Capacitor
├── node_modules/              # Dependências Node (Capacitor, CLI, etc.)
├── www/                       # Código-fonte web embarcado no APK (webDir)
│   ├── index.html             # Shell único (SPA) com todas as views e modais
│   ├── manifest.json          # Manifesto PWA
│   ├── sw.js                  # Service Worker
│   ├── css/                   # Folhas de estilo modulares
│   ├── js/                    # Módulos JavaScript (ordem de carga via <script defer>)
│   ├── fonts/                 # Fontes locais (Roboto Mono)
│   ├── vendor/                # Bibliotecas vendored (Swiper, PDF.js)
│   └── *.png                  # Ícones e favicon
├── capacitor.config.json      # Configuração do Capacitor (appId, webDir, plugins)
├── package.json               # Dependências e scripts
├── assetlinks.proposed.json   # Configuração de Digital Asset Links
└── web-baseline.sha256        # Referência de hash baseline
```

- **App ID:** `com.onrender.cifras_app2.twa`
- **Nome:** `CifraMaster`
- **WebDir:** `www`
- **Plugin nativo habilitado:** `CapacitorHttp` (`enabled: true`)

---

## 2. Ordem de Carregamento (`www/index.html`)

### Folhas de Estilo (CSS)
Carregadas nesta ordem (regras posteriores sobrescrevem as anteriores):
1. `vendor/swiper/swiper-bundle.min.css` — Estilos base do pager horizontal (Swiper).
2. `css/base.css` — Reset, tokens globais de tema, variáveis CSS, tipografia e utilitários.
3. `css/home.css` — Layout principal da tela Início, cabeçalho, barra de pílulas, cards e dock inferior.
4. `css/settings.css` — Tela/seção de Configurações, seletores de tema escuro (fundo e cards), sliders e HSV picker.
5. `css/tuner.css` — Interface do afinador cromático/violão e metrônomo.
6. `css/home-sections.css` — Seções dinâmicas da Home (Meus setlists, 2 colunas, Últimas tocadas, indicador deslizante das pílulas e overrides do tema escuro de 2 superfícies).
7. `css/reader.css` — Leitor de cifras, rolagem automática, transposição e controles.
8. `css/modals.css` — Bottom sheets padronizados, menus de contexto, diálogos sólidos e overlays.

### Scripts (JavaScript)
1. `js/native-api.js` — Ponte com APIs nativas/Capacitor (sem `defer`).
2. `js/state.js` — Estado global da aplicação, preferências e helpers compartilhados.
3. `js/context-sheet.js` — Componente reutilizável de bottom sheet para menus de contexto (3 pontos e long-press).
4. `vendor/swiper/swiper-bundle.min.js` — Biblioteca do pager horizontal.
5. `js/home-pager.js` — Integração com Swiper na tela Início + indicador deslizante contínuo e rolagem centralizada da barra de pílulas.
6. `js/chords.js` — Parsing, formatação e transposição de cifras e acordes.
7. `js/storage-drive.js` — Persistência local, cache offline e sincronização com Google Drive.
8. `js/home.js` — Renderização da tela Início, pílulas de filtro, setlists, últimas tocadas e navegação do dock.
9. `js/reader.js` — Leitor de cifras, modo palco e ações de reprodução.
10. `js/chord-modal-and-direct-edit.js` — Modal de diagrama de acordes e edição direta de cifras.
11. `js/editor-playlists.js` — Criação, edição e organização de setlists/playlists e músicas.
12. `js/online-search.js` — Busca e importação de cifras online.
13. `js/tuner.js` — Afinador (detecção de pitch + visual) e metrônomo.
14. `js/settings.js` — Configurações, menu lateral (gaveta), backup/restauração e sistema de temas.
15. `js/home-search.js` — Busca local dentro do repertório e fila rápida.
16. `js/app.js` — Bootstrap da aplicação, listeners globais e gerenciamento do botão Voltar do Android.

---

## 3. Subsistemas Principais

### 3.1 Pager Horizontal da Tela Início (`js/home-pager.js`)
- Substitui o swipe manual pelo **Swiper** dentro de `#home-content`.
- Cada aba (Início + pílulas de filtro) é um `.home-pager-slide` com posição de rolagem vertical preservada independentemente.
- **Fonte única de verdade:** `pageFloat` contínuo em `[0, N-1]`, lido do `translate` do Swiper (`setTranslate`) durante o arrasto e via `requestAnimationFrame` durante transições.
- **Indicador deslizante (`#home-tabs-sliding-indicator`):** único elemento atrás das pílulas (dentro de `#home-tabs-primary-row`), com `left`, `width`, `top` e `height` interpolados em tempo real a partir das métricas em cache (`pillMetrics`).
- **Rolagem da barra de pílulas:** centralização contínua baseada no centro interpolado da pílula ativa, com clamp em `[0, maxScroll]`, pausa automática enquanto o usuário arrasta a barra manualmente (`userDraggingRail`).
- **Desempenho:** hidratação das abas adiada para `slideChangeTransitionEnd` e pré-carregamento de abas vizinhas com debounce (`45ms`).

### 3.2 Sistema de Temas (Escuro — 2 Superfícies)
Definido em `css/base.css`, `css/settings.css` e `css/home-sections.css`:
- `--background-color` (padrão `#121212`): fundo geral das telas, cabeçalhos, leitor e menus.
- `--surface-color` (padrão `#212121`): cards, pílulas, botões secundários, barra inferior e campos.
- `--surface-pressed`: clareamento sutil de `--surface-color` (`+4%` de luminosidade).
- `--border`: `#FFFFFF1F` (bordas e divisores de `1px`).
- **Controles em Configurações:**
  - Seletor HSV (`#cfg-hsv-picker`) + sliders independentes para intensidade do fundo de botões (`#cfg-accent-intensity`) e intensidade do destaque (`#cfg-accent-fg-intensity`).
  - Sliders contínuos para luminosidade de fundo (`0%–18%`) e de cards/menus (`9%–24%`), com trava automática de contraste (`surfaceL >= bgL + 5`).
- O tema claro permanece funcional via `:root[data-theme="light"]`.

### 3.3 Menus de Contexto e Bottom Sheets (`js/context-sheet.js` + `css/modals.css`)
- Componente reutilizável para menus de 3 pontos e clique longo em setlists e músicas.
- Animação de entrada/saída de `200ms`, camada escura de `50%` sem desfoque, altura máxima controlada, arraste para fechar e suporte ao botão Voltar do Android.
- Diálogos de confirmação curtos (ex.: deletar) permanecem como pop-ups centralizados sólidos sem desfoque (`#cm-dialog-modal`).

### 3.4 Armazenamento e Offline (`js/storage-drive.js`)
- Persistência local das cifras, setlists e preferências do usuário.
- Sincronização e backup/restauração (JSON e exportação ZIP de TXT) integrados ao Google Drive.
- Indicador no topo para músicas indisponíveis offline, com painel inferior de download em lote e progresso.

### 3.5 Afinador e Metrônomo (`js/tuner.js` + `css/tuner.css`)
- Afinador com suporte a `Violão / Guitarra` e visualização com rastro fino (`1.5 * dpr`).
- Metrônomo com compasso, subdivisão e chaves seletoras padronizadas com o afinador.

---

## 4. Bibliotecas Vendored (`www/vendor/`)
- **Swiper** (`swiper-bundle.min.js` / `.css`): pager horizontal da tela Início.
- **PDF.js** (`pdf.min.js` / `pdf.worker.min.js`): importação de cifras em PDF.

---

## 5. Desenvolvimento e Validação

- **Preview local:** servir a pasta `www/` (ex.: `http://127.0.0.1:8085/`).
- **Validação rápida de sintaxe:**
  ```bash
  node --check www/js/home-pager.js
  ```
- **Empacotamento Android (Capacitor):** quando desejar sincronizar com o projeto nativo e gerar APK:
  ```bash
  npx cap sync android
  ```
