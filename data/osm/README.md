# Malha viária (OpenStreetMap)

Arquivos gerados por `pnpm osm:import` (não versionados):

| Arquivo | Conteúdo |
|---|---|
| `region.json` | Resposta bruta do Overpass API (JSON) com as vias carroçáveis e as relações de restrição de conversão da área de operação (Ciudad del Este, Foz do Iguaçu e Ponte da Amizade). |
| `region.meta.json` | Origem, consulta Overpass, recorte (bbox), data do download, contagens e licença. |

A aplicação lê `region.json` (caminho em `OSM_GRAPH_PATH`) ao iniciar e monta o grafo de rotas em memória.
Depois de reimportar, reinicie a aplicação.

## Como importar

```bash
pnpm osm:import                              # baixa do Overpass (OVERPASS_URL)
pnpm osm:import --from-file meu-dump.json    # usa um JSON do Overpass já baixado
docker compose --profile tools run --rm osm-import
```

Se o Overpass público estiver indisponível, rode a consulta gravada em `region.meta.json`
(ou gerada por `overpassQuery()` de `@fronteira/core`) em outra instância Overpass e use `--from-file`.

## Licença e atribuição

Dados © colaboradores do OpenStreetMap, disponíveis sob a
[Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/).
A atribuição "© OpenStreetMap contributors" deve permanecer visível no mapa (o MapLibre a exibe
a partir do estilo). Bases derivadas destes arquivos também ficam sob ODbL.

`apps/web/test/fixtures/grid.osm.json` é uma malha **SIMULADA** (grade) usada apenas em testes; não representa ruas reais.
