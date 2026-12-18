# Serviço de visão do Fronteira GPS. Contexto: services/vision
#   docker build -t fronteira-vision services/vision
FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt pyproject.toml ./
RUN pip install --no-cache-dir -r requirements.txt
COPY fronteira_vision ./fronteira_vision
RUN pip install --no-cache-dir --no-deps . && useradd -r -u 10001 vision
USER vision
# Quadros ficam só em memória; o contêiner não precisa de volume gravável.
ENTRYPOINT ["fronteira-vision"]
CMD ["run"]
