FROM node:24-alpine
WORKDIR /app
COPY package.json server.js ./
COPY src/variants.js ./src/
COPY dist/index.html ./dist/
USER node
CMD ["node", "server.js", "--lan"]
