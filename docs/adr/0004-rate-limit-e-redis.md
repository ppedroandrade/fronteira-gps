# ADR 0004 — Rate limit em memória; Redis só quando houver várias instâncias

**Status:** aceita

## Decisão
Limites (login, rotas, relatos, votos) são contados em memória por instância. Redis não entra no MVP.

## Quando mudar
Ao rodar mais de uma instância da aplicação, trocar `src/server/rate-limit.ts` por implementação em Redis
(o serviço já está comentado no `docker-compose.yml`) e usar o mesmo Redis para invalidar o cache de restrições.
