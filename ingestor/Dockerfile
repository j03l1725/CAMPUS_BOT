FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY index.js ./
# Los PDFs se montan en /docs (DOCS_DIR). DATABASE_URL y GEMINI_API_KEY vienen del entorno.
CMD ["node", "index.js"]
