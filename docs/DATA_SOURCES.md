# Fontes de dados

| Dado | Fonte | Qualidade mostrada | Situação |
|---|---|---|---|
| Malha viária | OpenStreetMap via Overpass (`pnpm osm:import`) | real (OSM) | Precisa ser importada. Licença ODbL, atribuição visível no mapa. |
| Malha de testes | `apps/web/test/fixtures/grid.osm.json` (grade sintética) | **simulada** | Só para testes e demonstração; a interface mostra aviso. |
| Mapa base (tiles) | OpenFreeMap (padrão), configurável | — | Para tráfego alto, usar servidor próprio ou provedor contratado. |
| Restrições locais | Operadores no painel, com fonte e data de verificação | real (quando ativa) | Só `ativa` + dentro do horário afeta rotas. |
| Acessos da ponte | Seed inicial com coordenadas **aproximadas** | pendente de validação | Validar em campo antes de ativar. |
| Fila / tempo de espera | Ingestão autenticada ou operador | real/estimada com validade de 30 min | **Nenhuma fonte ativa** → "indisponível". |
| Tempo de travessia | — | indisponível | Sem fonte. |
| Trânsito por trecho | Ingestão (`segment_conditions`) | — | **Nenhuma fonte ativa**. |
| Câmeras | Serviço de visão sobre câmeras autorizadas | estimada, com confiança | 7 fontes cadastradas como pendentes de autorização; nenhuma em análise. Não raspar sem autorização escrita. |
| Relatos | Usuários anônimos | relato (não verificado) | Expiram; não alteram rotas. |

Tempos de deslocamento são **estimados** por tipo de via (sem trânsito real) e a interface diz isso.
