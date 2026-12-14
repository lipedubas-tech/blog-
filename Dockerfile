# Imagem do Fel.dubas para hospedagem em contêiner (Railway).
# O banco e os backups ficam no volume montado em /data; nada privado entra na imagem.
FROM node:24-slim
ENV NODE_ENV=production \
    ASTRO_TELEMETRY_DISABLED=1 \
    BIND=0.0.0.0 \
    PORT=8080 \
    DB_PATH=/data/archive.sqlite
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY astro.config.mjs ./
COPY src ./src
COPY public ./public
COPY server ./server
COPY scripts ./scripts
COPY studio ./studio
RUN npm run build
EXPOSE 8080
CMD ["node", "server/start.mjs"]
