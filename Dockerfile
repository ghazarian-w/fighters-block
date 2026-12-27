# Fighter's Block — static site (vanilla HTML/CSS/JS), no build step.
# Build:  docker build -t fighters-block .
# Run:    docker run -d --name fighters-block -p 8080:80 fighters-block
# Then open http://<your-server>:8080
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY . /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
