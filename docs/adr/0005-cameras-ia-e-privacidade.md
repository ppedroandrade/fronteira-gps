# ADR 0005 — Câmeras, IA e privacidade

**Status:** aceita (estrutura pronta; nenhuma fonte ativa)

## Contexto
No futuro, filas e trânsito podem ser estimados a partir de câmeras e modelos de visão. Isso envolve
autorização de terceiros e dados pessoais.

## Decisão
- Só entram câmeras/fontes **autorizadas por escrito** e cadastradas pelo operador. Nenhuma URL é inventada ou raspada.
- Fontes externas enviam **observações agregadas** (tamanho de fila, tempo de espera, condição de trecho) para
  `POST /api/ingest/observations` com chave própria (guardada como hash), e cada observação registra fonte,
  qualidade e confiança.
- Sem reconhecimento facial, sem leitura de placas e sem armazenar imagens no MVP.
- O app não começa por IA: primeiro dados de operadores e validação em campo.

## Consequências
Antes de ativar uma câmera: termo de autorização, avaliação de privacidade (LGPD no Brasil e a legislação de proteção de dados
vigente no Paraguai, conferida com assessoria jurídica) e definição de retenção.
