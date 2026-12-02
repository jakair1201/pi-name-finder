# Express API image. The React app is built separately (npm run build) and served by Caddy.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
ENV NODE_ENV=production PORT=3001
EXPOSE 3001
# Apply any new migrations, then start the API
CMD ["sh", "-c", "node server/migrate.js && node server/index.js"]
