# Build the app and bundle the server into one file.
FROM docker.io/denoland/deno:2.9.9 AS build
WORKDIR /app
COPY deno.json deno.lock ./
RUN deno install --frozen
COPY . .
RUN deno task build && deno bundle --platform deno --output server.js server/main.ts

# The image only holds the Deno runtime, the bundled server and the static files.
FROM docker.io/denoland/deno:alpine-2.9.9
WORKDIR /app
COPY --from=build /app/server.js ./
COPY --from=build /app/dist ./dist
USER deno
ENV HOST=0.0.0.0 PORT=8000
EXPOSE 8000
CMD ["run", "--no-remote", "--no-npm", "--allow-net", "--allow-read=dist", "--allow-env=HOST,PORT", "server.js"]
