# ADR 0001 — Monorepo pnpm com Next.js (sem NestJS no MVP)

**Status:** aceita

## Contexto
A especificação sugeria Next.js no front e NestJS opcional no back. O MVP tem uma equipe pequena, uma API
modesta e precisa ser simples de rodar e implantar.

## Decisão
- Monorepo pnpm: `packages/core` (domínio puro) e `apps/web` (Next.js App Router com Route Handlers para a API).
- Toda regra de negócio crítica (roteamento, restrições, comparação) fica em `packages/core`, sem dependência de framework.

## Consequências
- Um único deploy, um único processo. Menos peças para o MVP.
- Se a API crescer ou precisar escalar separada, `packages/core` pode ser usado por um serviço NestJS sem reescrita.
