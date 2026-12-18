# ADR 0003 — Transparência da qualidade dos dados

**Status:** aceita

## Contexto
Usuários tomam decisões (qual acesso, quando sair) com base no que o app mostra. Mostrar dado simulado ou
desatualizado como se fosse real causa dano e destrói a confiança.

## Decisão
Todo valor exibido é um `QualifiedValue` com qualidade `real | estimated | simulated | unavailable`,
confiança, fonte e horário. Regras:
- Observação de fila vale 30 minutos; depois vira **indisponível**.
- Sem dado de fila, a comparação é feita só pelo deslocamento e a interface avisa.
- Malha simulada (testes) gera faixa amarela permanente "Malha SIMULADA — não use para dirigir".
- Acessos `pending_validation` não são usados em produção (`SHOW_UNVALIDATED_ACCESSES=false`).
- Relatos de usuários nunca alteram rotas automaticamente.

## Consequências
Às vezes o app dirá "indisponível". Isso é intencional.
