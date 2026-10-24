# Licentic dashboard (React SPA served by nginx, which also proxies /api to the backend)

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Vite inlines these at build time: pass with --build-arg / compose "args"
ARG VITE_API_URL=""
ARG VITE_MEETHUB_REGISTER_URL=""
ARG VITE_INDIAMART_REGISTER_URL=""
ENV VITE_API_URL=$VITE_API_URL \
    VITE_MEETHUB_REGISTER_URL=$VITE_MEETHUB_REGISTER_URL \
    VITE_INDIAMART_REGISTER_URL=$VITE_INDIAMART_REGISTER_URL
RUN npm run build

FROM nginx:1.27-alpine
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/nginx-health > /dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
