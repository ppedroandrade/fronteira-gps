# ADR 0002 — Motor de rotas próprio em vez de Valhalla/GraphHopper

**Status:** aceita (reavaliar se a área de operação crescer)

## Contexto
O produto depende de restrições **locais, temporárias e por horário** (bloqueios de agentes de trânsito,
conversões proibidas em certos horários) editadas por operadores, e precisa **garantir** que nunca recomenda
um trajeto proibido. Valhalla e GraphHopper são excelentes, mas exigem reprocessar dados ou usar recursos
específicos (custom models, exclusões por polígono) para refletir mudanças frequentes, e são serviços extras
para operar.

## Decisão
Implementar em TypeScript um roteador por **estados de aresta** (Dijkstra) sobre a malha OSM da área de
operação, com bloqueios, sentido único e conversões proibidas aplicados em tempo de consulta, e validação
independente de toda rota devolvida.

## Consequências
- Restrição salva no painel vale na hora, sem reprocessamento.
- Testável com testes unitários e de propriedade (centenas de cenários aleatórios).
- Área pequena (CDE + Foz + ponte) mantém tempo de resposta baixo com grafo em memória.
- Sem tráfego histórico/tempo real: tempos são **estimados** por tipo de via, e a interface diz isso.
- Se a área crescer muito, migrar o cálculo para Valhalla/GraphHopper mantendo `validateRoute` como guarda.
