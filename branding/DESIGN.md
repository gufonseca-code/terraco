# DESIGN.md — Identidade Visual **Terraço**

> **Posicionamento:** Plataforma imobiliária digital *warm tech* brasileira — calma, transparente, humana e centrada no morador.  
> **Direção Visual:** Estética residencial de bairros arborizados brasileiros (varandas ensolaradas, cobogós, folhagens tropicais e luz natural) unida à clareza, leveza e precisão de produtos digitais contemporâneos (*Claude, Nubank, Notion, Airbnb*).

---

## 1. Símbolo & Logotipo (**Terraço**)

O logotipo da **Terraço** mantém o nome e a assinatura visual da marca: o símbolo geométrico **Degraus** (três patamares horizontais escalonados que remetem a terraços em níveis e evolução de fase) combinado ao wordmark em **serifa arredondada expressiva** (*Fraunces*).

### Versões Oficiais
* **Web Lockup (Horizontal / Empilhado):** Símbolo **Degraus** + wordmark `Terraço` em Grafite Quente (`#1C1B19`) sobre fundo Papel Limpo (`#FAF8F4`), ou invertido em Papel Limpo (`#FAF8F4`) sobre Verde Folha Urbano (`#1F6F50`) / Grafite Quente (`#1C1B19`).
* **Wordmark Specimen (Editorial):** Uso isolado do wordmark `Terraço` em serifa arredondada pesada (`#1C1B19`) permitido em cabeçalhos editoriais, capas e peças onde a marca já esteja contextualizada.
* **App Icon / Favicon:** Símbolo **Degraus** centralizado no *squircle* em Verde Folha Urbano (`#1F6F50`) com barras em Papel Limpo (`#FAF8F4`), ou em Amarelo Solar (`#F7C957`) com barras em Grafite Quente (`#1C1B19`).

### Regras de Uso
* **Área de respiro mínima:** `1×` a altura da barra superior do símbolo ao redor de todo o lockup.
* **Tamanho mínimo:** `24px` de altura para o lockup completo na web; `16px` para o símbolo isolado em favicons.
* **Proibido:** Aplicar gradientes 3D, distorcer as proporções dos degraus ou usar azul corporativo frio como fundo principal.

---

## 2. Paleta de Cores (**Bairro Arborizado & Warm Tech**)

Adotamos uma base neutra clara e quente que valoriza a fotografia real de arquitetura e reduz a fadiga visual, reservando o **Terracota/Coral** para ações principais e o **Verde Folha Urbano** para status, localização e indicadores positivos.

| Token | Hex | Papel na Interface | Proporção |
| :--- | :--- | :--- | :--- |
| `color.canvas` | `#FAF8F4` | **Papel Limpo** — Fundo principal da página e do app (calmo e luminoso) | 65% |
| `color.surface` | `#F3EFE6` | **Areia Clara** — Faixas tonais, superfícies de apoio e barras sutis | 15% |
| `color.elevated` | `#FFFFFF` | **Branco Puro** — Superfícies elevadas pontuais, popovers e modais | 5% |
| `color.ink.primary` | `#1C1B19` | **Grafite Quente** — Textos principais, títulos e wordmark | 10% |
| `color.ink.muted` | `#5C5852` | **Grafite Médio** — Subtítulos, metadados e legendas | — |
| `color.ink.inverse` | `#FAF8F4` | **Papel Claro** — Texto sobre superfícies escuras (`#1C1B19` ou `#1F6F50`) | — |
| `color.action.primary` | `#C84B1B` | **Terracota Ação (Primary Action)** — CTA principal de cada dobra (contraste AA com `#FFFFFF`) | 5% |
| `color.action.primaryHover` | `#AD3E14` | Estado hover/pressed de botões principais | — |
| `color.action.primarySoft` | `#FDECE5` | Preenchimento suave de destaque ativo ou seleção | — |
| `color.brand.highlight` | `#F06A36` | **Terracota Solar (Highlight)** — Acentos gráficos, bordas de destaque, ícones e *risograph* | — |
| `color.brand.leaf` | `#1F6F50` | **Urban Leaf Green** — Badges de status, indicadores de bairro e etapas concluídas | 5% |
| `color.brand.leafHover` | `#17573E` | Estado hover de elementos em Verde Folha | — |
| `color.brand.leafSoft` | `#E5F2EC` | Fundo suave para tags semânticas e disponibilidade | — |
| `color.brand.solar` | `#F7C957` | **Amarelo Solar** — Detalhes luminosos, destaques editoriais e ilustrações | 5% |
| `color.brand.solarSoft` | `#FFF6DC` | Fundo suave de realce editorial | — |
| `color.border.subtle` | `rgba(28, 27, 25, 0.10)` | **Divisória Sutil** — Linhas estruturais e separadores limpos (`1px`) | — |
| `color.border.strong` | `rgba(28, 27, 25, 0.22)` | **Contorno Ativo** — Estados de foco e bordas de controles interativos | — |

### Regras de Contraste & Uso de Cor
* **Foco único de ação:** Cada tela ou dobra deve ter **no máximo um ponto focal** em Terracota (`#C84B1B`). Não espalhar dezenas de botões laranjas na mesma viewport.
* **Contraste garantido:** Botões com texto `#FFFFFF` devem usar `color.action.primary` (`#C84B1B` / `#AD3E14`, contraste AA confortável). Reservar `#F06A36` (`color.brand.highlight`) para ícones, bordas de destaque e ilustrações. Sobre `#F7C957`, usar sempre texto `#1C1B19`.
* **Bloqueio de monotonia:** Alternar a base clara (`#FAF8F4`) com faixas tonais em Areia Clara (`#F3EFE6`) e pelo menos um bloco de alto contraste em **Grafite Quente (`#1C1B19`)** ou **Verde Folha Urbano (`#1F6F50`)** na página.

---

## 3. Tipografia & Hierarquia Editorial

O contraste entre uma **serifa orgânica e acolhedora** nos títulos e uma **sans-serif geométrica limpa** nos dados cria tensão visual contemporânea sem perder legibilidade em dispositivos móveis.

* **Display & Headlines (`typography.fontFamily.display`):** `'Fraunces', 'Fraunces Fallback', Georgia, serif`
  * *Uso:* Wordmark, títulos de hero, títulos de seção e nomes de empreendimentos (`text-wrap: balance`, peso `400` ou `500`).
  * *Configuração:* `font-variation-settings: "SOFT" 100, "WONK" 1`.
* **UI, Dados & Corpo (`typography.fontFamily.sans`):** `'Plus Jakarta Sans', 'Plus Jakarta Sans Fallback', system-ui, -apple-system, sans-serif`
  * *Uso:* Navegação, filtros interativos, metragens, valores (`R$`), prazos de entrega e botões.
  * *Precisão numérica:* Ativar `font-variant-numeric: tabular-nums` em todos os preços, áreas (`m²`), distâncias e contadores.
  * *Eyebrows & micro-rótulos em sentence case:* Sobretítulos (*eyebrows*), rótulos de formulário e prefixos de preço usam sempre **sentence case** com tracking natural (`type-ui-meta` ou `type-ui-micro`). **Proibido** combinar `uppercase` com `tracking-wide`, `tracking-wider` ou `tracking-widest` (validado automaticamente por `npm run check-css-hygiene`).

### Escala Tipográfica
| Token | Tamanho | Line-Height | Peso | Uso |
| :--- | :--- | :--- | :--- | :--- |
| `typography.scale.display-xl` | `clamp(2rem, 4.2vw, 3.25rem)` | `1.04` | `500` | Hero principal desktop (tracking `-0.03em`) |
| `typography.scale.display-lg` | `clamp(1.625rem, 2.8vw, 2.25rem)` | `1.1` | `500` | Títulos de seção (tracking `-0.025em`) |
| `typography.scale.heading-md` | `clamp(1.25rem, 2vw, 1.5rem)` | `1.2` | `500` | Títulos de empreendimentos e blocos editoriais (tracking `-0.015em`) |
| `typography.scale.heading-sm` | `1.125rem` (`18px`) | `1.25` | `500` | Subtítulos de cards, pilares e blocos compactos (tracking `-0.015em`) |
| `typography.scale.body-md` | `1rem` (`16px`) | `1.55` | `400` | Texto corrido e descrições principais |
| `typography.scale.ui-label` | `0.875rem` (`14px`) | `1.35` | `500` | Botões, chips de filtro e controles |
| `typography.scale.ui-meta` | `0.8125rem` (`13px`) | `1.4` | `400` | Rótulos técnicos, bairro, entrega e metadados |
| `typography.scale.ui-micro` | `0.75rem` (`12px`) | `1.25` | `400` | Badges compactos, contadores e micro-rótulos técnicos |

---

## 4. Filosofia *Human-Centered* & Regras Anti-"AI Slop"

Para atrair um público jovem adulto e evitar o visual genérico de templates automatizados, toda interface deve seguir estas diretrizes estruturais:

1. **Menos *Cards*, Mais Superfície Viva:**
   * **Não** envolva todo conteúdo em retângulos brancos arredondados com sombra (`bg-elevated`). Deixe textos, listas, fotografias e filtros pousarem diretamente sobre `#FAF8F4` ou `#F3EFE6`, organizados por tipografia, alinhamento e linhas sutis (`1px`).
   * **Proibido *box-inside-a-box*:** Nunca coloque uma subcaixa arredondada com fundo distinto dentro de outro card (ex.: grade de especificações dentro de uma caixa cinza dentro de um card branco).
   * **Chrome claro sempre opaco (sem *glassmorphism* sobre papel):** Cabeçalhos fixos, barras de navegação, bandejas flutuantes e controles claros usam superfícies sólidas (`bg-canvas`, `bg-surface`, `bg-elevated` ou `bg-surface-container-*`) com borda hairline `border-border-subtle` (e sombra quente quando elevados), **sem** `backdrop-blur-*`. Reservar `backdrop-blur-*` exclusivamente para overlays escuros (`bg-ink/*`) diretamente sobre fotografia ou mapa e para `dialog::backdrop` (validado automaticamente por `npm run check-css-hygiene`).
2. **Fotografia Como Protagonista (Estilo Editorial / Airbnb):**
   * Imagens de imóveis, varandas, interiores e ruas de Belo Horizonte devem ter respiro e proporção generosa, sem molduras pesadas ou botões `w-full` espremidos no meio do card cortando a leitura.
3. **Interação Direta & Sem Fricção (Estilo Notion / Nubank):**
   * Filtros e simuladores devem responder instantaneamente na interface com chips compactos e feedback claro, sem exigir formulários longos ou cadastro prévio.
4. **Prioridade *Mobile-First* e Controle de Scroll:**
   * **Nunca** empilhe 3 ou mais cards verticais grandes em sequência no mobile. Use trilhos horizontais com `overflow-x-auto snap-x snap-mandatory` (mostrando ~82% da largura do item para insinuar o próximo) ou layouts horizontais compactos.
   * **Nunca** empilhe grupos de filtros em colunas únicas verticais no mobile; use `flex flex-wrap gap-2` com chips proporcionais ao conteúdo.
   * Mantenha espaçamentos verticais enxutos no mobile (`py-12` a `py-16`) para que cada dobra entregue valor imediato.
5. **Variação Real de Ritmo:**
   * Evite repetir a mesma estrutura de seção (ex.: título à esquerda + caixa à direita) mais de duas vezes seguidas. Alterne vitrine fotográfica, barra de descoberta interativa, faixa editorial de alto contraste e navegação limpa.

---

## 5. Layout, Formas & Movimento (*M3 Expressive*)

* **Container & Grid:** Largura máxima de `1280px` (`max-w-7xl`), padding lateral de `16px` (mobile), `24px` (tablet) e `32px` (desktop).
* **Escala de Raios:**
  * `radius.sm`: `8px` (inputs e divisões internas)
  * `radius.md`: `16px` (miniaturas e controles táteis; `14px` em morphing de chips ativos)
  * `radius.lg`: `24px` (fotografias editoriais e painéis de destaque)
  * `radius.xl`: `28px` (containers principais pontuais)
  * `radius.pill`: `9999px` (CTAs principais, chips em repouso e barras de busca)
* **Sombras Quentes (uso econômico):**
  * `shadow.chip`: `0 2px 8px -2px rgba(28, 27, 25, 0.08)`
  * `shadow.card`: `0 8px 24px -6px rgba(28, 27, 25, 0.07)`
  * `shadow.floating`: `0 24px 56px -14px rgba(28, 27, 25, 0.14), 0 4px 12px -2px rgba(28, 27, 25, 0.05)`
* **Movimento & Acessibilidade:**
  * Curvas espaciais M3 Expressive (`motion.easing.springFast` em `320ms` e `motion.easing.springDefault` em `420ms`, com aprimoramento progressivo via `linear(...)`) para *shape morphing* sutil entre `pill` e `14px` em chips/toggles ativos, combinadas à curva de efeitos (`motion.easing.ui` / `motion.easing.expressiveReturn`: `cubic-bezier(0.2, 0, 0, 1)` em `200ms`) para transições rápidas de cor, borda e estado.
  * Respeitar obrigatoriamente `@media (prefers-reduced-motion: reduce)` zerando durações (`0ms`), deslocamentos e escalas de pressão (`1`).

---

## 6. Direção de Arte: Fotografia & Ilustração *Risograph*

* **Fotografia Principal (70% do peso visual):** Luz natural quente, varandas com plantas, interiores vividos, pessoas conversando em casa e ruas arborizadas de Belo Horizonte.
* **Ilustração *Risograph* & Arcos Botânicos (30% de acento editorial):** Ilustrações leves de prédios com cobogós, varandas e arcos com samambaias e costela-de-adão nas cores da paleta (`#1F6F50`, `#F06A36`, `#F7C957`, `#1C1B19`), usadas pontualmente no Hero, em estados vazios ou em destaques de bairro — sem poluir a interface inteira.

---

## 7. Tom de Voz & Microcopy

Claro, direto e acolhedor, como conversar com alguém que conhece bem Belo Horizonte e respeita a sua decisão:

| Contexto | Evitar (Imobiliário Tradicional) | Usar (**Terraço Warm Tech**) |
| :--- | :--- | :--- |
| **Chamada Principal** | *Encontre o imóvel dos seus sonhos.* | *Seu próximo canto em BH, sem burocracia.* |
| **Ação Principal** | *Solicitar Atendimento* | *Buscar imóveis* / *Ver lançamentos* |
| **Ficha Técnica** | *Consulte condições com nossos corretores.* | *Plantas, valores e entrega abertos na página, onde o preço estiver disponível; caso contrário, no WhatsApp.* |
| **Contato** | *Preencha o formulário para receber contato.* | *Chame no WhatsApp só sobre o que interessa.* |

---

## 8. Arquivos de Tokens
* [tokens.json](./tokens.json) — Fonte única de verdade (canonical schema) do Design System.
* [tokens.css](./tokens.css) — Variáveis CSS geradas automaticamente a partir de `tokens.json` via `npm run build:tokens` e validadas no CI por `npm run check-tokens` e `npm run check-css-hygiene`.
