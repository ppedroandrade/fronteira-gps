# Épicos e estado do MVP

Legenda: ✅ feito · 🟡 parcial · ⛔ bloqueado por dado/credencial externa · ⬜ não iniciado

| # | Épico | Estado | Observações |
|---|---|---|---|
| E1 | Fundação (monorepo, banco PostGIS, CI, Docker) | ✅ | Build da imagem Docker validado só no CI/máquina local. |
| E2 | Malha viária OSM | 🟡 ⛔ | Importador pronto e testado com arquivo; download do Overpass precisa ser rodado com internet (`pnpm osm:import`). |
| E3 | Motor de rotas com restrições locais | ✅ | Bloqueio, sentido único, conversão proibida, janelas de horário, alternativas, validação. Testes de propriedade. |
| E4 | Mapa público mobile-first (PT/ES, claro/escuro) | ✅ | Geolocalização com permissão, escolha de país, rotas, instruções, legenda. |
| E5 | Painel administrativo | ✅ | Restrições (desenho + pré-visualização do casamento com a malha), acessos, observações de fila, relatos, auditoria. |
| E6 | Acessos da ponte e fim da fila | 🟡 ⛔ | Estrutura pronta. Coordenadas aproximadas, **pendentes de validação em campo**. |
| E7 | Comparação de acessos e tempo total | 🟡 ⛔ | Funciona; sem fonte de fila a comparação usa só o deslocamento (avisado). |
| E8 | Relatos colaborativos | ✅ | Anônimos, com expiração, votos e moderação; não alteram rotas. |
| E9 | Câmeras e visão computacional | 🟡 ⛔ | Cadastro com autorização, serviço de visão e ingestão prontos e testados (vídeo simulado). 7 fontes pendentes de autorização do dono (docs/CAMERAS.md). |
| E10 | Trânsito em tempo real | ⛔ | Sem fonte autorizada. Estrutura de `segment_conditions` pronta. |
| E11 | Navegação curva a curva / voz | ⬜ | Fora do MVP (risco de distração; avaliar depois). |

## Próximos passos sugeridos
1. Importar a malha real e revisar visualmente as vias da cabeceira da ponte nos dois lados.
2. Validar em campo os acessos (entrada e fim de fila) e ativá-los no painel.
3. Cadastrar as restrições conhecidas (horários de bloqueio de agentes de trânsito) com fonte e data.
4. Definir uma fonte de fila (operadores, contagem manual, parceria oficial) e cadastrá-la na ingestão.
5. Configurar `SESSION_SECRET` forte, HTTPS e backup do banco no servidor de produção.
