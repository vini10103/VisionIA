VISIONIA - VERSÃO FLASK

Estrutura:
- app.py: servidor Flask e inferência YOLO
- templates/index.html: HTML
- static/css/style.css: visual
- static/js/script.js: interação e câmera

INSTALAÇÃO:
1. Copie o arquivo yolo26m.pt que você já usa para a pasta raiz deste projeto.
2. Abra o terminal dentro da pasta VisionIA_Flask.
3. Crie/ative um ambiente virtual, se desejar:
   python -m venv .venv
   .venv\Scripts\activate
4. Instale dependências:
   pip install -r requirements.txt
5. Execute:
   python app.py
6. Abra:
   http://localhost:5000

NOTAS:
- A câmera no navegador funciona em localhost ou HTTPS.
- O acesso por IP de rede no celular pode exigir HTTPS.
- O reconhecimento em tempo real envia quadros da câmera ao servidor Python.
- YOLO26m continua pré-treinado; as classes disponíveis são limitadas ao modelo.
