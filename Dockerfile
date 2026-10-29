FROM node:22-slim AS build
WORKDIR /app
# Prisma's migration engine needs OpenSSL (also used to pick the right engine binary)
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
# Make sure the migration engine binary is downloaded into node_modules
RUN npx prisma --version
RUN npm run build
RUN npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=build /app/package.json /app/prisma.config.ts ./
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
# Apply pending migrations, then start the server
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/bin/www.js"]
