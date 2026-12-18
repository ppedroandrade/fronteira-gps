# Câmeras

## Situação em 18/12/2026

Nenhuma câmera pública da Ponte da Amizade tem termos que permitam captura automática. Todas estão
cadastradas no painel como **pendentes de autorização**, sem endereço de stream. O sistema (banco + API)
impede analisar uma câmera sem autorização registrada.

| Fonte (slug) | Dono | Lado | O que mostra | Termos |
|---|---|---|---|---|
| portal-cidade-amizade-sentido-paraguai | Portal da Cidade Foz | BR | Ponte, fila saindo do Brasil | Proíbem scraping e reprodução sem consentimento escrito |
| portal-cidade-amizade-sentido-brasil | Portal da Cidade Foz | BR | Fila indo para o Brasil (PTZ) | idem |
| portal-cidade-br277-aduana | Portal da Cidade Foz | BR | Aduana brasileira | idem |
| portal-cidade-br277-sentido-ponte | Portal da Cidade Foz | BR | BR-277 chegando à ponte | idem |
| genz-aduana | GenZ / Montreal Inversiones | PY | Aduana paraguaia (rotativa) | "Todos os direitos reservados" |
| atacado-connect | Atacado Connect | PY | Ponte e aduana PY (rotativa) | Sem termos publicados |
| mega-eletronicos-ponte | Mega Eletrônicos | PY | Aduana PY e ponte | "Todos os direitos reservados" |

Os contatos de cada dono estão na pesquisa `cameras-research.md` (pasta do projeto).
Observação: o site filaponte.com.br já conta veículos sobre várias dessas câmeras; não sabemos se tem acordo.

## Como ligar uma câmera depois da autorização

1. Obter a autorização **por escrito** do dono (e-mail ou documento).
2. `pnpm source:create --name "Serviço de visão"` (mostra a chave uma vez).
3. Painel → Câmeras: Situação "Autorizada" com a referência do documento.
4. Preencher endereço do stream (o dono informa), acesso ligado, fonte de dados e `analysisConfig`
   (ver services/vision/README.md). Clicar "Habilitar análise".
5. Rodar o serviço: `docker compose --profile vision up -d vision` com `FRONTEIRA_VISION_KEY` no `.env`.

## Mensagem pronta para pedir autorização

> Olá! Sou o Pedro, do projeto Fronteira GPS, um app gratuito que mostra rotas legais até a Ponte da Amizade.
> Gostaríamos de usar a imagem da câmera de vocês só para **contar veículos e estimar o tamanho da fila**.
> O que fazemos: o vídeo é analisado em memória e descartado na hora; não gravamos imagem, não identificamos
> pessoas, rostos ou placas; publicamos apenas números (ex.: "fila de ~300 m") com crédito a vocês.
> Pedimos: (1) autorização por escrito para esse uso, (2) se possível, acesso direto ao stream e (3) se a câmera
> gira, um enquadramento fixo da ponte. Podemos conversar?

> ¡Hola! Soy Pedro, del proyecto Fronteira GPS, una app gratuita que muestra rutas legales hasta el Puente de la
> Amistad. Queremos usar la imagen de su cámara solo para **contar vehículos y estimar el largo de la fila**.
> El video se analiza en memoria y se descarta; no guardamos imágenes ni identificamos personas, rostros o chapas;
> publicamos solo números con crédito a ustedes. Pedimos autorización por escrito y, si es posible, acceso
> directo al stream y un encuadre fijo del puente. ¿Podemos conversar?
