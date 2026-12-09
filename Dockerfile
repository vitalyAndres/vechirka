FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @vechirka/client build
ENV NODE_ENV=production PORT=2567 DATA_DIR=/data
VOLUME /data
EXPOSE 2567
CMD ["pnpm", "--filter", "@vechirka/server", "start"]
