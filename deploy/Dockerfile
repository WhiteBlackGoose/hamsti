FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js live.js guard.js ./
COPY admin/ ./admin/
COPY src/physics.js src/geography.js src/variants.js ./src/
COPY dist/index.html ./dist/
RUN mkdir /state && chown node:node /state
USER node
CMD ["node", "server.js", "--lan"]
