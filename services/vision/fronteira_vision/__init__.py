"""Fronteira GPS — serviço de visão computacional.

Princípios (ver docs/adr/0005 e docs/CAMERAS.md):
- Só analisa câmeras que a API entrega como AUTORIZADAS e habilitadas.
- Conta apenas classes de veículo. Pessoas, rostos e placas não são detectados nem guardados.
- Frames ficam só em memória e são descartados após a inferência; nada é gravado em disco.
- Toda saída é agregada por janela de tempo, com qualidade "estimated" e confiança 0..1.
"""

__version__ = "0.1.0"
