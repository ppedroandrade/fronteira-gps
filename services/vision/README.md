# Serviço de visão (câmeras)

Conta veículos por sentido, veículos parados e estima o tamanho da fila a partir de câmeras
**autorizadas pelo dono**. Envia só números agregados para a API (`/api/ingest/camera-observations`),
com qualidade `estimated` e confiança 0..1.

- Analisa apenas as câmeras que a API entrega para a chave do serviço: autorizadas **e** habilitadas no painel.
- Não detecta pessoas, rostos nem placas; o YOLO só pede as classes carro, moto, ônibus e caminhão.
- Quadros ficam só na memória e são descartados após a análise. Nada é gravado.
- Detecta imagem congelada pelo conteúdo (o relógio "AO VIVO" dos players é do navegador).

## Rodar

```bash
python3 -m venv .venv && .venv/bin/pip install -e .[dev]
.venv/bin/pytest                                   # testes com vídeo SIMULADO

# Serviço contínuo (chave criada com `pnpm source:create --name "Serviço de visão"`)
FRONTEIRA_API_URL=https://seu-servidor FRONTEIRA_VISION_KEY=... .venv/bin/fronteira-vision run

# Analisar um vídeo seu, gravado com permissão (imprime JSON por janela; não envia nada)
.venv/bin/fronteira-vision analyze-file clipe.mp4 --config examples/analysis-config.example.json --window 30
```

Detectores:
- `motion` (padrão): diferença de fundo, sem modelo. Bom para câmera fixa; confiança máxima 0,6.
- `yolo`: `pip install -e .[yolo]` e um arquivo de pesos local (`--weights` ou `YOLO_WEIGHTS`). Confiança máxima 0,9.

Câmeras PTZ ou rotativas mudam o enquadramento e quebram a linha de contagem: peça ao dono um preset fixo.

## Configuração por câmera (`analysisConfig`, no painel)

Coordenadas normalizadas (0..1) sobre o quadro:
- `countingLine`: 2 pontos. Quem cruza do lado esquerdo para o direito do vetor (1º → 2º ponto) vai em `inDirection`.
  Ex.: linha horizontal da esquerda para a direita → quem desce na imagem vai em `inDirection`.
- `queueLane`: polilinha da faixa de fila, **começando na cabeça** (perto da ponte/aduana).
- `queueLaneLengthM`: comprimento real dessa faixa, medido em campo.
- `roi` (opcional): polígono; o resto do quadro é ignorado.

Teste com clipe real: `FRONTEIRA_VISION_CLIP=clipe.mp4 FRONTEIRA_VISION_CLIP_CONFIG=config.json pytest -s -k real_clip`.
