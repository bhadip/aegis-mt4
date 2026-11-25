FROM node:20-alpine
RUN apk add --no-cache curl
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY VERSION ./VERSION
COPY bridge ./bridge
COPY web ./web
RUN mkdir -p /app/bridge/data
EXPOSE 8765
HEALTHCHECK --start-period=3s --interval=5s --timeout=3s --retries=3 CMD curl -fsS http://127.0.0.1:8765/api/health || exit 1
CMD ["node", "bridge/server.js"]
