# Fronteira GPS

Plataforma web de mobilidade para a travessia **Ciudad del Este (PY) ↔ Foz do Iguaçu (BR)** pela Ponte da Amizade.
Mostra rotas **legais** até o acesso da ponte, respeitando bloqueios, sentidos únicos e conversões proibidas
cadastrados por operadores locais, e deixa claro o que é dado **real, estimado, simulado ou indisponível**.

> Estado: **MVP funcional**. A malha viária real (OpenStreetMap) precisa ser importada (`pnpm osm:import`),
> e os pontos de acesso da ponte precisam de **validação em campo** antes de ir para produção. Veja
> [O que falta](#o-que-falta-e-o-que-está-bloqueado).

## O que já funciona

- **Mapa público** (mobile-first, PT/ES, claro/escuro): geolocalização com permissão, escolha "Ir para o Brasil" /
  "Ir para o Paraguai", comparação de acessos, instruções, restrições ativas no mapa, legenda e avisos de qualidade de dados.
- **Motor de rotas próprio** (`packages/core`): nunca recomenda via bloqueada, contramão ou conversão proibida.
  Coberto por testes unitários e **testes de propriedade** (centenas de cenários aleatórios).
- **Restrições locais** com janela de horário (inclusive madrugada), validade, fuso, sentido e status
  (`ativa`, `em revisão`, `inativa`). Só restrições ativas e vigentes afetam as rotas.
- **Painel administrativo** protegido (`/admin`): desenhar restrições no mapa com pré-visualização de como
  elas casam com a malha, gerenciar acessos e observações de fila, moderar relatos, trilha de auditoria.
- **Relatos de usuários** anônimos (acidente, bloqueio, fila…), com expiração e votos. **Nunca alteram rotas
  sozinhos** — servem de alerta e de pista para o operador.
- **API de ingestão** autenticada por chave, pronta para receber observações de fila/trânsito de fontes
  futuras (câmeras autorizadas, IA), sempre com origem e qualidade registradas.
- **Docker Compose**, **CI** (GitHub Actions: typecheck, testes, build, e2e com Playwright).

## Estrutura

```
packages/core   Domínio puro em TypeScript: geo, grafo, roteamento, restrições, acessos, qualidade dos dados
apps/web        Next.js (App Router): interface pública, painel admin, API (route handlers), scripts, migrações
data/osm        Malha OSM importada (não versionada)
docs/           Arquitetura, ADRs, épicos, fontes de dados
```

Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Decisões em [docs/adr](docs/adr).

## Como rodar

Requisitos: Node 22+, pnpm 10, PostgreSQL 16 com PostGIS (ou Docker).

### Opção A — Docker Compose

```bash
cp .env.example .env                     # defina SESSION_SECRET (openssl rand -base64 48)
docker compose --profile tools run --rm osm-import   # baixa a malha real do OSM
docker compose up -d                     # banco + migrações + web em http://localhost:3000
docker compose --profile tools run --rm seed         # acessos iniciais (pendentes de validação)
docker compose --profile tools run --rm tools pnpm admin:create --email voce@exemplo.com --role admin
```

### Opção B — local

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # ajuste DATABASE_URL e SESSION_SECRET
set -a; source apps/web/.env.local; set +a     # os scripts abaixo leem as variáveis do ambiente
pnpm db:migrate
pnpm osm:import                                # ou: pnpm osm:import --from-file dump-overpass.json
pnpm db:seed:dev                               # acessos iniciais da ponte (PENDENTES de validação)
pnpm admin:create --email voce@exemplo.com --role admin
pnpm dev                                       # http://localhost:3000  ·  painel: /admin
```

Sem malha real ainda? Para ver a interface funcionando, use a grade **simulada** de testes
(a interface mostra um aviso amarelo "Malha SIMULADA"):

```bash
OSM_GRAPH_PATH=test/fixtures/grid.osm.json OSM_GRAPH_KIND=simulated pnpm dev
```

### Testes

```bash
pnpm typecheck
pnpm --filter @fronteira/core test   # motor de rotas (unitários + propriedades), não precisa de banco
pnpm --filter @fronteira/web test    # integração da API; precisa de PostGIS (TEST_DATABASE_URL)
pnpm test:e2e                        # Playwright; precisa de navegadores (npx playwright install)
```

## Regras do produto (não negociáveis)

1. Dado simulado nunca é apresentado como real. Todo valor tem rótulo: **real, estimado, simulado ou indisponível**.
2. Nenhuma URL de câmera ou fonte de dados é inventada; só entram fontes autorizadas e cadastradas.
3. O roteamento nunca recomenda via bloqueada, contramão ou conversão proibida (testado).
4. Nunca recomenda furar fila; o destino é sempre o **fim da fila** / acesso oficial.
5. Sem pagamentos, anúncios ou reconhecimento facial.
6. Interface que não distrai o motorista: poucos toques, texto grande, sem animações desnecessárias.

## O que falta e o que está bloqueado

| Item | Situação |
|---|---|
| Malha viária real | **Rodar `pnpm osm:import`** numa máquina com internet (o ambiente onde o MVP foi feito não alcança o Overpass). |
| Acessos da ponte | Coordenadas **aproximadas**, status `pending_validation`. Validar em campo e ativar no painel. |
| Fila e tempo de travessia | **Sem fonte de dados.** A interface mostra "indisponível" e compara só o deslocamento. A API de ingestão já existe. |
| Trânsito em tempo real | Indisponível (sem fonte autorizada). |
| Câmeras | Só a estrutura (cadastro + ingestão). Nenhuma câmera cadastrada. |
| Imagem Docker | `docker compose config` validado; o build da imagem não foi executado no ambiente do MVP. Roda no CI/máquina local. |

Mais detalhes em [docs/EPICS.md](docs/EPICS.md) e [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Licenças de dados

Malha © colaboradores do OpenStreetMap (ODbL). Estilo de mapa padrão: OpenFreeMap (configurável via
`NEXT_PUBLIC_MAP_STYLE_LIGHT` / `NEXT_PUBLIC_MAP_STYLE_DARK`).
