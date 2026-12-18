# Arquitetura

## Visão geral

```
Navegador (mobile)                      Navegador (operador)
  Mapa público  ──────┐                    Painel /admin ──┐
                      ▼                                     ▼
              Next.js (apps/web) — Route Handlers /api/*  + proxy.ts (sessão do painel)
                      │
     ┌────────────────┼──────────────────────────────┐
     ▼                ▼                              ▼
 routing-service   repos/* (pg)                 auth / rate-limit / auditoria
 (grafo em memória)   │
     │                ▼
     │          PostgreSQL + PostGIS
     ▼
 @fronteira/core (puro): grafo, Dijkstra, restrições, matching, acessos, qualidade
     ▲
 data/osm/region.json (Overpass, importado por script)
```

Um único processo Node atende a interface e a API. O grafo viário é montado em memória ao iniciar
(a área de operação é pequena: algumas dezenas de milhares de arestas), e as restrições ativas são lidas do
banco e convertidas em **restrições do grafo** a cada alteração (cache invalidado pelo painel).

## packages/core

Código sem dependência de framework ou banco, 100% testável:

| Módulo | Responsabilidade |
|---|---|
| `geo.ts` | Distâncias, rumos, projeção em segmento. |
| `region.ts` | Recorte da área de operação (bbox) e centro do mapa. |
| `graph.ts` | Monta grafo **dirigido por aresta** a partir do OSM: `oneway`, velocidades estimadas por tipo de via, índice espacial em grade. |
| `osm.ts` | Converte resposta do Overpass, incluindo relações `restriction` (no_left_turn, only_straight_on…). |
| `restrictions.ts` | Esquema das restrições locais e `isRestrictionInEffect` (dias, horário, janela que cruza meia-noite, validade, fuso). |
| `matching.ts` | Associa a linha desenhada no painel às arestas do grafo (tolerância + rumo). Linha que não casa gera **aviso**, nunca é ignorada em silêncio. |
| `router.ts` | Dijkstra sobre estados de aresta (permite proibir conversões), penalidade por conversão, retorno só em becos, rotas alternativas por penalização, `validateRoute` como defesa em profundidade. |
| `access.ts` / `compare.ts` | Acessos da ponte, observações de fila com validade (30 min) e ranking: por tempo **total** quando há dados de fila, ou só **deslocamento** (avisado na interface). |
| `quality.ts` | `QualifiedValue`: valor + qualidade (`real`, `estimated`, `simulated`, `unavailable`) + confiança + fonte + horário. |
| `reports.ts` | Tipos de relato, tempo de expiração, regras de confirmação. |

Garantia central: **toda rota devolvida passa por `validateRoute`**, que recusa qualquer aresta bloqueada,
contramão ou conversão proibida. Se o Dijkstra tivesse um bug, a rota seria descartada, não mostrada.

## apps/web

- `src/app/page.tsx` + `src/components/map/*`: interface pública (MapLibre).
- `src/app/admin/**` + `src/components/admin/*`: painel.
- `src/app/api/**`: API pública (`/api/routes`, `/api/restrictions`, `/api/accesses`, `/api/reports`, `/api/meta`, `/api/health`…),
  API do painel (`/api/admin/**`) e ingestão (`/api/ingest/observations`).
- `src/server/*`: env, banco, autenticação, rate limit, serviço de rotas, repositórios.
- `migrations/*.sql`: esquema (PostGIS para geometrias).
- `scripts/*`: migração, importação OSM, seed, criação de usuário.

### Segurança do painel

Senhas com scrypt; sessão em cookie `HttpOnly`, `SameSite=Strict`, assinado com HMAC, 8 h; usuário
conferido no banco a cada requisição (desativar corta o acesso). Mutações exigem mesma origem.
Login com limite de tentativas. Toda alteração vai para `audit_log`. Papéis: `admin` e `editor`.

### Dados e privacidade

Relatos são anônimos: guardamos apenas um hash diário (com sal) do cliente, para limitar abuso e votos
duplicados. Não há conta de usuário público, rastreamento de localização no servidor nem reconhecimento facial.
A localização do usuário é usada só no navegador e enviada pontualmente para calcular a rota.

## Câmeras (services/vision)

Serviço Python separado. Busca na API só as câmeras autorizadas e habilitadas para sua chave, analisa os
quadros em memória (detector por movimento ou YOLO), agrega por janela e envia para
`/api/ingest/camera-observations`. A API grava a observação e, se a confiança permitir, gera uma observação
de fila do acesso com qualidade `estimated`. Detalhes no ADR 0006 e em docs/CAMERAS.md.

## Escalabilidade (quando for preciso)

- Rate limit em memória → Redis quando houver mais de uma instância (ADR 0004).
- Motor próprio → Valhalla/GraphHopper se a área crescer muito (ADR 0002).
- Grafo é recarregado por instância; com várias instâncias, invalidar cache por evento (LISTEN/NOTIFY).
