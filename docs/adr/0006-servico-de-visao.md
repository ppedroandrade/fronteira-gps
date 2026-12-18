# ADR 0006 — Serviço de visão em Python, ligado por autorização

**Status:** aceita

## Contexto
Câmeras são a fonte mais promissora de fila e fluxo na ponte, mas nenhuma câmera pública encontrada tem
termos que permitam captura automática (ver docs/CAMERAS.md). Visão computacional é mais madura em Python.

## Decisão
- Serviço separado em `services/vision` (Python, OpenCV; YOLO opcional), sem acesso ao banco.
- A autorização mora na API e no banco, não no serviço: o serviço só recebe, por `GET /api/ingest/cameras`,
  câmeras **autorizadas e habilitadas** para a sua chave. O banco recusa endereço de stream em fonte não
  autorizada e recusa habilitar sem referência da autorização. Revogar desliga e apaga o endereço.
- Saída só agregada por janela (contagem por sentido, por classe, parados, fila em metros, ocupação),
  com `quality` e `confidence`. A fila só vira observação de fila do acesso com confiança ≥ 0,5, imagem
  não congelada e qualidade `estimated`.
- Privacidade: só classes de veículo, sem rosto, placa ou pessoa; quadros não são gravados (teste automatizado
  verifica o código).
- Dois detectores: por movimento (sem modelo, confiança máx. 0,6) e YOLO (pesos locais, confiança máx. 0,9).

## Consequências
- Nada roda contra câmera de terceiros até o dono autorizar e um admin registrar a referência no painel.
- Câmeras PTZ/rotativas exigem preset fixo para contagem confiável.
