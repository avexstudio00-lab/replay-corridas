# Replay de Corridas

Protótipo de aplicação web que monta um vídeo vertical (1080×1920, formato Reels) do dia de trabalho de um motorista de aplicativo: o carrinho percorre cada trajeto no mapa, com o selo do app (Uber ou 99), o valor da corrida e o faturamento acumulado.

## Como usar
1. Escolha o tipo e a cor do carro.
2. Escolha a cor do mapa e a cor do caminho.
3. Cadastre as corridas: horário, app, categoria, valor, km e tempo (opcionais: se ficarem vazios, vêm da rota calculada), origem e destino (busca de endereço) e uma legenda.
4. **Pré-visualizar** para assistir; **Gerar vídeo** para gravar e baixar (MP4 no Chrome/Safari atuais, WebM nos demais).

As corridas ficam salvas no navegador.

## Narração
Em "Narração das legendas" o usuário escolhe uma das 4 vozes masculinas em português (Faber, Cadu, Jeff, Edresson, modelos Piper da rhasspy, licença MIT). A voz é gerada no próprio navegador, sem servidor e sem custo; o modelo (~60 MB) é baixado uma vez e fica guardado. A legenda de cada corrida é narrada quando aparece, e o trecho se alonga se a fala for mais longa que a animação.

## Instalar como app
O site é um PWA: no Android/Chrome/Edge aparece o botão **Instalar**; no iPhone, o botão mostra o passo a passo (Compartilhar → Adicionar à Tela de Início). Depois de instalado, abre em tela cheia com ícone próprio.

## Tecnologia
- Site estático (HTML/CSS/JS puro), sem etapa de build. Deploy na Vercel.
- Mapa: MapLibre GL + estilos CARTO (dados © OpenStreetMap).
- Rotas: OSRM (servidor público de demonstração). Para produção, trocar por um servidor próprio ou Mapbox.
- Busca de endereços: Photon (komoot).
- Vídeo: o mapa é renderizado fora da tela e composto num `<canvas>` junto com os overlays; a gravação usa `MediaRecorder`.

## Arquivos
- `index.html`: estrutura da página
- `styles.css`: visual
- `cars.js`: desenho dos carros vistos de cima
- `app.js`: estado, rotas, linha do tempo da animação, overlays e exportação
- `voice.js`, `vendor/piper-phonemize.js`: narração (Piper + ONNX Runtime Web)
- `pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/`: instalação como app
